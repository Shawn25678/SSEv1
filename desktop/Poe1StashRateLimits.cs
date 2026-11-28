using System.Net;

namespace ExileLedger;

// Observations are serialized by the stash request gate.
internal sealed class Poe1StashRateLimits
{
    readonly Dictionary<(string Policy, string Rule, int Period, int Max), Queue<DateTimeOffset>> _windows = new();
    readonly List<(int Period, int Max, Queue<DateTimeOffset> Requests)> _currentWindows = new();

    public DateTimeOffset NextBatchAt(int requestsNeeded, DateTimeOffset now)
    {
        var readyAt = now;
        foreach (var (period, max, requests) in _currentWindows)
        {
            // A batch larger than a window's capacity still uses the per-request throttle.
            if (requestsNeeded > max) continue;
            var slotsNeeded = requests.Count - (max - requestsNeeded);
            if (slotsNeeded <= 0) continue;
            var expires = requests.ElementAt(slotsNeeded - 1).AddSeconds(period + 1d);
            if (expires > readyAt) readyAt = expires;
        }
        return readyAt;
    }

    public (TimeSpan Wait, string Scope, bool ServerLimited) Observe(HttpResponseMessage response, DateTimeOffset now)
    {
        string[] Header(string key) => response.Headers.TryGetValues(key, out var values)
            ? string.Join(",", values).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            : [];

        var policy = Header("X-Rate-Limit-Policy").FirstOrDefault() ?? "";
        var pause = TimeSpan.Zero;
        var pauseScope = "";
        var windowWait = TimeSpan.Zero;
        var windowScope = "";
        if (response.StatusCode == HttpStatusCode.OK) _currentWindows.Clear();
        foreach (var rule in Header("X-Rate-Limit-Rules"))
        {
            var rules = Header("X-Rate-Limit-" + rule);
            var states = Header("X-Rate-Limit-" + rule + "-State");
            var ruleKey = rule.ToLowerInvariant();
            var scope = ruleKey is "ip" or "account" or "client" ? ruleKey : "";
            for (var i = 0; i < Math.Min(rules.Length, states.Length); i++)
            {
                var limit = rules[i].Split(':');
                var state = states[i].Split(':');
                if (limit.Length != 3 || state.Length != 3
                    || !int.TryParse(limit[0], out var max) || max < 1
                    || !int.TryParse(limit[1], out var period) || period < 1
                    || !int.TryParse(state[0], out var hits) || hits < 0
                    || !int.TryParse(state[1], out var statePeriod) || statePeriod != period
                    || !int.TryParse(state[2], out var penalty)) continue;

                if (penalty > pause.TotalSeconds)
                {
                    pause = TimeSpan.FromSeconds(penalty);
                    pauseScope = scope;
                }
                if (response.StatusCode != HttpStatusCode.OK) continue;

                var key = (policy, ruleKey, period, max);
                if (!_windows.TryGetValue(key, out var requests))
                    _windows[key] = requests = new Queue<DateTimeOffset>();
                var cutoff = now.AddSeconds(-period);
                while (requests.TryPeek(out var at) && at <= cutoff) requests.Dequeue();
                requests.Enqueue(now);
                var observedHits = Math.Min(hits, max);
                while (requests.Count > observedHits) requests.Dequeue();
                // Outside requests have no timestamp. The first observation is their latest possible time.
                while (requests.Count < observedHits) requests.Enqueue(now);
                _currentWindows.Add((period, max, requests));
                if (requests.Count < max) continue;
                var untilNextSlot = requests.Peek().AddSeconds(period) - now;
                if (untilNextSlot > windowWait)
                {
                    windowWait = untilNextSlot;
                    windowScope = scope;
                }
            }
        }

        var retry = response.Headers.RetryAfter;
        var wait = retry?.Delta ?? (retry?.Date - now) ?? TimeSpan.Zero;
        if (pause > wait) wait = pause;
        var limited = response.StatusCode == HttpStatusCode.TooManyRequests;
        if (limited && wait <= TimeSpan.Zero)
            wait = retry is null ? TimeSpan.FromMinutes(1) : TimeSpan.FromSeconds(1);
        if (wait > TimeSpan.Zero) return (wait + TimeSpan.FromSeconds(1), pauseScope, true);
        return (windowWait > TimeSpan.Zero ? windowWait + TimeSpan.FromSeconds(1) : TimeSpan.Zero, windowScope, false);
    }
}
