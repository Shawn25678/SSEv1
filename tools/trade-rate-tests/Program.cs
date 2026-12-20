using System.Net;
using System.Net.Http.Headers;
using ExileLedger;

// Offline. Exercise the production gate with a virtual clock and synthetic sends.
static void Assert(bool condition, string message)
{
    if (!condition) throw new Exception(message);
}

static HttpResponseMessage Response(string? rules = null, string? state = null, int status = 200)
{
    var response = new HttpResponseMessage((HttpStatusCode)status);
    if (rules != null)
    {
        response.Headers.Add("X-Rate-Limit-Rules", "Ip");
        response.Headers.Add("X-Rate-Limit-Ip", rules);
        if (state != null) response.Headers.Add("X-Rate-Limit-Ip-State", state);
    }
    return response;
}

var now = DateTimeOffset.FromUnixTimeSeconds(1800000000);
Poe2TradeGate Gate() => new(() => now, (pause, _) => { now += pause; return Task.CompletedTask; });
int count = 0;
Task<HttpResponseMessage> Send(CancellationToken _)
{
    count++;
    return Task.FromResult(Response());
}

const string root = "https://www.pathofexile.com/api/";
foreach (var route in new[] { "search", "exchange", "fetch", "data" })
{
    Assert(Poe2TradeGate.Route(root + "trade/" + route + "/test") == null, "PoE 1 entered PoE 2 gate");
    Assert(Poe2TradeGate.Route(root + "trade2/" + route + "/test") == route, "PoE 2 route missed");
}
// Stress fixture, not an assumption about the live trade site's limits.
// Send the same four 100-result searches with the old and new stopping rules.
async Task<(int requests, int wait, bool limited)> FourChecks(bool previous)
{
    var limiter = Gate();
    int searches = 0, fetches = 0;
    for (int i = 0; i < 4; i++)
    {
        using var check = limiter.BeginCheck(false);
        using var search = await limiter.SendAsync("search", check, _ =>
            Task.FromResult(Response("20:60:60", $"{++searches}:60:0")));
        Assert(search != null, "Unexpected search failure");
        for (int batch = 0; batch < 10; batch++)
        {
            using var result = await limiter.SendAsync("fetch", check, _ =>
                Task.FromResult(Response("40:200:60", $"{++fetches}:200:0")));
            Assert(result != null, "Unexpected fetch failure");
            if (!previous && Poe2TradeGate.HasQuote(root + "trade2/fetch/", check, Enumerable.Repeat("exalted", 10))) break;
        }
    }
    var status = limiter.Status();
    return (searches + fetches, status.WaitMs, status.Limited);
}
var legacy = await FourChecks(true);
var current = await FourChecks(false);
Assert(legacy.requests == 44 && legacy.wait > 0 && !legacy.limited, "Old fetch window did not fill");
Assert(current.requests == 8 && current.wait == 0, "New checks spent extra requests");
Console.WriteLine($"Synthetic four-check replay: {legacy.requests} to {current.requests} requests, local wait {legacy.wait}ms to {current.wait}ms.");
var gate = Gate();
const string fetchRoot = root + "trade2/fetch/";
Assert(!Poe2TradeGate.HasQuote(root + "trade/fetch/", null, ["chaos"]), "PoE 1 stopped early");
Assert(!Poe2TradeGate.HasQuote(fetchRoot, null, []), "Empty price batch stopped early");
Assert(Poe2TradeGate.HasQuote(fetchRoot, null, ["vaal"]), "Manual quote fetched redundant offers");
using (var manualCard = gate.BeginCheck(false, cardPrice:true))
using (var automaticCard = gate.BeginCheck(true))
{
    foreach (var price in new[] { manualCard, automaticCard })
    {
        Assert(!Poe2TradeGate.HasQuote(fetchRoot, price, ["vaal"]), "Cards lost currency fallback");
        Assert(Poe2TradeGate.HasQuote(fetchRoot, price, ["vaal", "divine"]), "Cards fetched past usable quote");
    }
}
Assert(gate.Status().WaitMs == 0, "Cold start");
var start = now;
for (int i = 0; i < 10; i++) (await gate.SendAsync("fetch", null, Send))!.Dispose();
Assert(count == 10 && now - start >= TimeSpan.FromSeconds(9), "Unpaced batches without headers");
gate = Gate();
using var card = gate.BeginCheck(true);
using var first = await gate.SendAsync("fetch", card, _ =>
    Task.FromResult(Response("3:10:30,10:60:60", "2:10:0,9:60:0")));
Assert(await gate.SendAsync("fetch", card, Send) == null, "Cards took final slot");
Assert(gate.Status().WaitMs == 0 && card.Deferred && !gate.Status().Limited, "Reserved slot blocked foreground");
Assert(gate.Status().CardReadyAt == now.AddSeconds(62).ToUnixTimeMilliseconds(), "Wrong Cards wake time");
using (var manual = gate.BeginCheck(false))
{
    using var last = await gate.SendAsync("fetch", manual, Send);
    Assert(last != null && count == 11, "Last slot unavailable to manual check");
}
Assert(gate.Status().Route == "fetch" && !gate.Status().Limited, "Wrong limit source");
now += TimeSpan.FromSeconds(15);
Assert(await gate.SendAsync("fetch", null, Send) == null && count == 11, "Long window ignored");
using var independent = await gate.SendAsync("exchange", null, Send);
Assert(independent != null, "Independent exchange window blocked");
now += TimeSpan.FromSeconds(48);
using var reset = await gate.SendAsync("fetch", card, Send);
Assert(reset != null, "Window never reopened");

// A short wait must not lose a manual check. Use the same server policy
// across two routes and enforce both the IP and the account rules.
gate = Gate();
var shared = Response("10:60:60", "2:60:0");
shared.Headers.Remove("X-Rate-Limit-Rules");
shared.Headers.Add("X-Rate-Limit-Rules", "Ip,Account");
shared.Headers.Add("X-Rate-Limit-Policy", "shared");
shared.Headers.Add("X-Rate-Limit-Account", "2:5:10");
shared.Headers.Add("X-Rate-Limit-Account-State", "2:5:0");
using var sharedSearch = await gate.SendAsync("search", null, _ => Task.FromResult(shared));
Assert(gate.Status().WaitMs == 7000, "Account cap ignored");
var other = Response();
other.Headers.Add("X-Rate-Limit-Policy", "shared");
using var sharedFetch = await gate.SendAsync("fetch", null, _ => Task.FromResult(other));
Assert(await gate.SendAsync("fetch", null, Send) == null, "Same policy got a separate budget");
now += TimeSpan.FromSeconds(5);
var before = now;
using var afterWait = await gate.SendAsync("fetch", null, Send);
Assert(afterWait != null && now > before, "Short wait lost or bypassed");

gate = Gate();
var bad = Response("12:10:30,48:60:60", "1:10:95,2:60:4", 429);
bad.Headers.RetryAfter = new RetryConditionHeaderValue(TimeSpan.FromSeconds(75));
using var rejected = await gate.SendAsync("search", null, _ => Task.FromResult(bad));
Assert(gate.Status().Limited && gate.Status().WaitMs >= 95000, "Longest penalty lost");
now += TimeSpan.FromSeconds(90);
Assert(await gate.SendAsync("fetch", null, Send) == null, "Early retry");
now += TimeSpan.FromSeconds(7);
var dated = Response(status:429);
dated.Headers.RetryAfter = new RetryConditionHeaderValue(now.AddSeconds(120));
using var dateRetry = await gate.SendAsync("fetch", null, _ => Task.FromResult(dated));
Assert(gate.Status().WaitMs >= 120000, "HTTP date ignored");
gate = Gate();
var delta = Response(status:429);
delta.Headers.RetryAfter = new RetryConditionHeaderValue(TimeSpan.FromSeconds(180));
using var deltaRetry = await gate.SendAsync("exchange", null, _ => Task.FromResult(delta));
Assert(gate.Status().WaitMs >= 180000, "Long Retry-After truncated");
gate = Gate();
using var plain = await gate.SendAsync("data", null, _ => Task.FromResult(Response(status:429)));
Assert(gate.Status().WaitMs >= 60000, "Missing bare 429 backoff");

// Interrupt between batches. A queued card must yield through the entire
// foreground search and fetch, even if the gate was busy when it arrived.
gate = Gate();
using var background = gate.BeginCheck(true);
var release = new TaskCompletionSource<HttpResponseMessage>();
var order = new List<string>();
Task<HttpResponseMessage> Log(string label)
{
    order.Add(label);
    return Task.FromResult(Response());
}
var inFlight = gate.SendAsync("fetch", background, _ => release.Task);
var waiting = gate.SendAsync("fetch", background, _ => Log("card"));
using (var manual = gate.BeginCheck(false))
{
    var search = gate.SendAsync("search", manual, _ => Log("search"));
    release.SetResult(Response());
    using var original = await inFlight;
    using var result = await search.WaitAsync(TimeSpan.FromSeconds(3));
    using var offers = await gate.SendAsync("fetch", manual, _ => Log("offers"));
    Assert(!waiting.IsCompleted, "Background interleaved a manual check");
}
using var resumed = await waiting.WaitAsync(TimeSpan.FromSeconds(3));
Assert(order.SequenceEqual(new[] { "search", "offers", "card" }), "Wrong send order");
try
{
    using var manual = gate.BeginCheck(false);
    await gate.SendAsync("search", manual, _ => throw new HttpRequestException());
}
catch (HttpRequestException) { }
using var recovered = await gate.SendAsync("fetch", background, Send).WaitAsync(TimeSpan.FromSeconds(3));
Assert(recovered != null, "Failed send stranded gate");
using (var manual = gate.BeginCheck(false))
{
    var queued = gate.SendAsync("fetch", background, _ => throw new Exception("Sent after game switch"));
    gate.CancelChecks();
    try { await queued; throw new Exception("Game switch failed to cancel waiting work"); }
    catch (OperationCanceledException) { }
}
Console.WriteLine("Passed offline PoE 2 pacing, windows, penalties, manual priority, recovery and PoE 1 route isolation.");
