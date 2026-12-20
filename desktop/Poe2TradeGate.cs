using System.Net;
using System.Net.Http;

namespace ExileLedger;

// Only the trade2 routes use this gate. The desktop bridge and its continuations
// run on the UI thread. Never block that thread while waiting for a response.
internal sealed class Poe2TradeGate
{
    static readonly string[] Routes = ["search", "fetch", "exchange", "data"];
    readonly Func<DateTimeOffset> clock;
    readonly Func<TimeSpan, CancellationToken, Task> delay;
    readonly SemaphoreSlim sending = new(1, 1);
    readonly Dictionary<string, string> policies = new();
    readonly Dictionary<(string Policy, string Rule, int Period, int Cap), Queue<DateTimeOffset>> windows = new();
    DateTimeOffset penaltyUntil, nextSend;
    string penaltyRoute = "search";
    TaskCompletionSource? idle;
    readonly HashSet<Check> active = new();
    int foreground;

    internal Poe2TradeGate(Func<DateTimeOffset>? clock = null, Func<TimeSpan, CancellationToken, Task>? delay = null)
    {
        this.clock = clock ?? (() => DateTimeOffset.UtcNow);
        this.delay = delay ?? Task.Delay;
    }

    internal static string? Route(string url)
    {
        const string prefix = "https://www.pathofexile.com/api/trade2/";
        if (!url.StartsWith(prefix, StringComparison.Ordinal)) return null;
        return url[prefix.Length..].Split('/', 2)[0];
    }

    // A foreground price check owns priority across search, fetches and fallbacks.
    // Its lifetime is shorter than the WebView timeout so abandoned work cannot
    // wake up after a cooldown and consume more slots.
    internal sealed class Check : IDisposable
    {
        readonly Poe2TradeGate gate;
        readonly CancellationTokenSource budget;
        internal bool Background { get; }
        internal bool CardPrice { get; init; }
        internal bool Deferred { get; set; }
        internal CancellationToken Token => budget.Token;

        internal Check(Poe2TradeGate gate, bool background, int seconds)
        {
            this.gate = gate;
            Background = background;
            budget = new(TimeSpan.FromSeconds(seconds));
            gate.active.Add(this);
            if (!background && ++gate.foreground == 1)
                gate.idle = new(TaskCreationOptions.RunContinuationsAsynchronously);
        }

        internal void Cancel() => budget.Cancel();

        public void Dispose()
        {
            if (!gate.active.Remove(this)) return;
            budget.Dispose();
            if (!Background && --gate.foreground == 0)
            {
                gate.idle!.TrySetResult();
                gate.idle = null;
            }
        }
    }

    internal Check BeginCheck(bool background, int seconds = 40, bool cardPrice = false) =>
        new(this, background, seconds) { CardPrice = background || cardPrice };

    // PoE 2 price searches are sorted cheapest first. A usable batch is enough
    // for the quote. Preserve Cards' first convertible offer (see cardQuoteUsable).
    internal static bool HasQuote(string fetchRoot, Check? check, IEnumerable<string> currencies)
    {
        if (Route(fetchRoot) != "fetch") return false;
        if (check?.CardPrice != true) return currencies.Any();
        return currencies.Any(c => c.StartsWith("divine", StringComparison.OrdinalIgnoreCase) ||
            c.StartsWith("exalt", StringComparison.OrdinalIgnoreCase) ||
            c.StartsWith("chaos", StringComparison.OrdinalIgnoreCase) ||
            c.Equals("mirror", StringComparison.OrdinalIgnoreCase));
    }

    internal void CancelChecks()
    {
        foreach (var check in active.ToArray()) check.Cancel();
    }

    string Policy(string route) => policies.GetValueOrDefault(route, route);

    DateTimeOffset Ready(string policy, DateTimeOffset now, bool background)
    {
        var ready = penaltyUntil;
        foreach (var (key, hits) in windows)
        {
            if (key.Policy != policy) continue;
            var lifetime = TimeSpan.FromSeconds(key.Period + 2d);
            while (hits.TryPeek(out var at) && at + lifetime <= now) hits.Dequeue();
            // Keep the final slot for an interactive check where possible.
            var cap = background ? Math.Max(1, key.Cap - 1) : key.Cap;
            if (hits.Count < cap) continue;
            var expires = hits.ElementAt(hits.Count - cap) + lifetime;
            if (expires > ready) ready = expires;
        }
        return ready;
    }

    internal (int WaitMs, bool Limited, string Route, int Hits, int Max, int Window, long CardReadyAt) Status()
    {
        var now = clock();
        var route = penaltyUntil > now ? penaltyRoute : "search";
        var ready = Ready(Policy(route), now, false);
        foreach (var other in Routes)
        {
            var until = Ready(Policy(other), now, false);
            if (until > ready) (route, ready) = (other, until);
        }
        var wait = (int)Math.Clamp(Math.Ceiling((ready - now).TotalMilliseconds), 0, int.MaxValue);
        int used = 0, max = 0, period = 0;
        foreach (var (key, hits) in windows)
        {
            if (key.Policy != Policy(route) || (max > 0 && (long)hits.Count * max <= (long)used * key.Cap)) continue;
            (used, max, period) = (hits.Count, key.Cap, key.Period);
        }
        // Let the Cards queue sleep before starting another search if it
        // couldn't fetch the results without taking the manual slot.
        var cardReady = Math.Max(Ready(Policy("search"), now, true).ToUnixTimeMilliseconds(),
            Ready(Policy("fetch"), now, true).ToUnixTimeMilliseconds());
        return (wait, penaltyUntil > now, route, used, max, period, Math.Max(0, cardReady));
    }

    internal async Task<HttpResponseMessage?> SendAsync(string route, Check? check,
        Func<CancellationToken, Task<HttpResponseMessage>> send)
    {
        var background = check?.Background == true;
        var token = check?.Token ?? CancellationToken.None;
        while (true)
        {
            if (background && idle is { } busy) await busy.Task.WaitAsync(token);
            await sending.WaitAsync(token);
            TimeSpan pause;
            try
            {
                if (background && foreground > 0) continue;
                token.ThrowIfCancellationRequested();
                var now = clock();
                var policy = Policy(route);
                var ready = Ready(policy, now, background);
                // Return available offers on a long wait. Do not retry a 429.
                if (penaltyUntil > now || ready > now.AddSeconds(3))
                {
                    if (check != null) check.Deferred = true;
                    return null;
                }
                pause = (ready > nextSend ? ready : nextSend) - now;
                if (pause <= TimeSpan.Zero)
                {
                    var learned = false;
                    foreach (var (key, hits) in windows)
                    {
                        if (key.Policy != policy) continue;
                        hits.Enqueue(now);
                        learned = true;
                    }
                    // Pace individual HTTP requests even before rules arrive.
                    nextSend = now.AddMilliseconds(learned ? 500 : 1000);
                    var response = await send(token);
                    Observe(route, response, clock());
                    return response;
                }
            }
            finally { sending.Release(); }
            // Never hold the send lock while a background request sleeps.
            await delay(pause, token);
        }
    }

    void Observe(string route, HttpResponseMessage response, DateTimeOffset now)
    {
        string[] Header(string name) => response.Headers.TryGetValues(name, out var values)
            ? string.Join(",", values).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            : [];
        var previousPolicy = Policy(route);
        if (Header("X-Rate-Limit-Policy").FirstOrDefault() is { } policy) policies[route] = policy;
        var currentPolicy = Policy(route);
        if (currentPolicy != previousPolicy)
        {
            // A route's first response may identify a policy already used by another route.
            foreach (var (key, hits) in windows)
                if (key.Policy == currentPolicy) hits.Enqueue(now);
        }
        var retry = response.Headers.RetryAfter;
        var wait = retry?.Delta ?? (retry?.Date - now) ?? TimeSpan.Zero;
        foreach (var rule in Header("X-Rate-Limit-Rules"))
        {
            var limits = Header("X-Rate-Limit-" + rule);
            var states = Header("X-Rate-Limit-" + rule + "-State");
            for (int i = 0; i < limits.Length; i++)
            {
                var limit = limits[i].Split(':');
                if (limit.Length < 2 || !int.TryParse(limit[0], out var cap) || cap <= 0 ||
                    !int.TryParse(limit[1], out var period) || period <= 0) continue;
                var key = (Policy: currentPolicy, Rule: rule.ToLowerInvariant(), Period: period, Cap: cap);
                if (!windows.TryGetValue(key, out var hits))
                {
                    // A changed cap supersedes the old one for the same rule and period.
                    var old = windows.Keys.FirstOrDefault(k => k.Policy == key.Policy && k.Rule == key.Rule && k.Period == period);
                    if (!windows.Remove(old, out hits))
                    {
                        hits = new();
                        hits.Enqueue(now);
                    }
                    windows[key] = hits;
                }
                if (i >= states.Length) continue;
                var state = states[i].Split(':');
                if (state.Length >= 3 && int.TryParse(state[2], out var seconds) && seconds > wait.TotalSeconds)
                    wait = TimeSpan.FromSeconds(seconds);
                if (state.Length < 2 || !int.TryParse(state[1], out var interval) || interval != period ||
                    !int.TryParse(state[0], out var used)) continue;
                // Other clients can consume quota. Their timestamps are unknown.
                while (hits.Count < Math.Min(used, cap)) hits.Enqueue(now);
            }
        }
        if (response.StatusCode == HttpStatusCode.TooManyRequests && wait <= TimeSpan.Zero)
            wait = TimeSpan.FromMinutes(1);
        if (wait > TimeSpan.Zero)
        {
            penaltyRoute = route;
            penaltyUntil = now + wait + TimeSpan.FromSeconds(1);
        }
    }
}
