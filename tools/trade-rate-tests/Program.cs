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
// Large external counts must be recorded as one sample on the UI thread.
{
    var large = Gate();
    using var response = await large.SendAsync("search", null, _ =>
        Task.FromResult(Response("1000000:60:60", "1000000:60:0")));
    Assert(large.Status() is { Hits: 1000000, WaitMs: 62000 }, "External count lost");
    now += TimeSpan.FromSeconds(62);
    Assert(large.Status() is { Hits: 0, WaitMs: 0 }, "External usage did not expire");
    using var firstBatch = await large.SendAsync("search", null, _ =>
        Task.FromResult(Response("5:60:60", "2:60:0")));
    now += TimeSpan.FromSeconds(5);
    using var secondBatch = await large.SendAsync("search", null, _ =>
        Task.FromResult(Response("5:60:60", "5:60:0")));
    Assert(large.Status() is { Hits: 5, WaitMs: 57000 }, "Wrong first expiry");
    now += TimeSpan.FromSeconds(57);
    Assert(large.Status() is { Hits: 3, WaitMs: 0 }, "Wrong grouped expiry");
}
// Stress fixture, not an assumption about the live trade site's limits.
// Send the same four 100-result searches with the old and new stopping rules.
async Task<(int requests, int wait, bool limited)> FourChecks(bool previous)
{
    var limiter = Gate();
    int searches = 0, fetches = 0;
    for (int i = 0; i < 4; i++)
    {
        using var check = limiter.BeginCheck(false, overlay:true);
        using var search = await limiter.SendAsync("search", check, _ =>
            Task.FromResult(Response("20:60:60", $"{++searches}:60:0")));
        Assert(search != null, "Unexpected search failure");
        for (int batch = 0; batch < 10; batch++)
        {
            using var result = await limiter.SendAsync("fetch", check, _ =>
                Task.FromResult(Response("40:200:60", $"{++fetches}:200:0")));
            Assert(result != null, "Unexpected fetch failure");
            if (!previous && Poe2TradeGate.StopAfterBatch(root + "trade2/fetch/", check, Enumerable.Repeat("exalted", (batch + 1) * 10))) break;
        }
    }
    var status = limiter.Status();
    return (searches + fetches, status.WaitMs, status.Limited);
}
var legacy = await FourChecks(true);
var current = await FourChecks(false);
Assert(legacy.requests == 44 && legacy.wait > 0 && !legacy.limited, "Old fetch window did not fill");
Assert(current.requests == 8 && current.wait == 0, "Expected one search and one fetch per manual overlay");
Console.WriteLine($"Synthetic four-check replay: {legacy.requests} to {current.requests} requests, local wait {legacy.wait}ms to {current.wait}ms.");
foreach (var separate in new[] { true, false })
{
    var paced = Gate();
    Task<HttpResponseMessage> Reply(string policy)
    {
        var response = Response("16:20:60", "1:20:0");
        response.Headers.Add("X-Rate-Limit-Policy", separate ? policy : "shared");
        return Task.FromResult(response);
    }
    using (var warmup = paced.BeginCheck(false, overlay:true))
    {
        using var search = await paced.SendAsync("search",warmup,_=>Reply("searchBudget"));
        var firstTime = now;
        using var page = await paced.SendAsync("fetch",warmup,_=>Reply("fetchBudget"));
        Assert((now-firstTime).TotalMilliseconds == 500, "Unconfirmed policies must still pace the first fetch");
    }
    now += TimeSpan.FromSeconds(2);
    using var manual = paced.BeginCheck(false, overlay:true);
    using var query = await paced.SendAsync("search",manual,_=>Reply("searchBudget"));
    var started = now;
    using var prices = await paced.SendAsync("fetch",manual,_=>Reply("fetchBudget"));
    var initial = (now-started).TotalMilliseconds;
    Assert(initial == (separate ? 0 : 500), "Wrong search to first-price interval");
    using var next = await paced.SendAsync("search",manual,_=>Reply("searchBudget"));
    Assert((now-started).TotalMilliseconds >= 1500, "Faster prices sped up consecutive searches");
    Console.WriteLine($"Simulated pacing only, separate={separate}: full={initial}ms, next search={(now-started).TotalMilliseconds}ms");
}
var gate = Gate();
const string fetchRoot = root + "trade2/fetch/";
{
    var independent = Gate();
    using var exchange = await independent.SendAsync("exchange", null, _ =>
        Task.FromResult(Response("1:20:60", "1:20:0")));
    var state = independent.Status();
    Assert(state.WaitMs > 0 && state.ListingReadyAt <= now.ToUnixTimeMilliseconds(),
        "Unrelated exchange window delayed the overlay");
    using var overlay = independent.BeginCheck(false, overlay:true);
    var phases = new List<string>();
    overlay.Progress = phases.Add;
    using var searched = await independent.SendAsync("search",overlay, _ =>
        Task.FromResult(Response("1:20:60","1:20:0")));
    Assert(independent.Status().ListingReadyAt > now.ToUnixTimeMilliseconds(),
        "Search budget missing from overlay");
    Assert(phases.SequenceEqual(new[]{"queue","search"}), "Missing overlay progress");
}
Assert(!Poe2TradeGate.StopAfterBatch(root + "trade/fetch/", null, ["chaos"]), "PoE 1 stopped early");
Assert(!Poe2TradeGate.StopAfterBatch(fetchRoot, null, []), "Empty price batch stopped early");
Assert(Poe2TradeGate.StopAfterBatch(fetchRoot, null, ["vaal"]), "Single quote fetched redundant offers");
{
    var limited = Gate();
    using var overlay = limited.BeginCheck(false, overlay:true);
    Assert(Poe2TradeGate.ListingTarget == 10, "Single batch of ten");
    foreach (int available in new[] { 0, 1, 9, 10 })
        Assert(Poe2TradeGate.StopAfterBatch(fetchRoot, overlay, Enumerable.Repeat("exalted",available)),
            "Overlay spent a second fetch for missing listings");
    using var page = await limited.SendAsync("fetch", overlay, _ =>
        Task.FromResult(Response("8:10:30,40:200:60", "1:10:0,38:200:0")));
    Assert(page != null && limited.Status().WaitMs == 0, "First batch blocked");
    using var nextCheck = await limited.SendAsync("fetch", overlay, _ => Task.FromResult(Response()));
    Assert(nextCheck != null, "Manual slot missing");
}
{
    var prices = new Poe2TradeGate.ListingCache<int>(() => now);
    var ids = Enumerable.Range(1,10).Select(n => n.ToString()).ToArray();
    var rows = Enumerable.Range(1,10).ToArray();
    var page = new Poe2TradeGate.ListingCache<int>.Page("League", "filter A", "first", ids, 100, rows, now);
    prices.Remember(page with { Rows = rows[..9] });
    prices.Remember(page with { QueryId = "" });
    Assert(prices.Find("League", "filter A") == null, "Incomplete result cached");
    prices.Remember(page);
    now = now.AddSeconds(35);
    Assert(prices.Find("League", "filter A") == page, "Exact repeat missed");
    Assert(prices.Find("League", "filter B") == null && prices.Find("Other", "filter A") == null, "Wrong query hit");
    Assert(prices.Find("League", "filter B", ids.Reverse().ToArray()) == null, "Order ignored");
    Assert(prices.Find("Other", "filter B", ids) == null, "Cross-league ID match");
    var same = prices.Find("League", "filter B", ids);
    Assert(same == page, "Identical ordered listings fetched again");
    prices.Remember(same! with {Body = "filter B", QueryId = "second"});
    now = now.AddSeconds(25);
    Assert(prices.Find("League", "filter B") == null, "Reuse extended stale data");
    for (int i=0; i<33; i++) prices.Remember(page with { Body = i.ToString(), At = now });
    Assert(prices.Find("League","0") == null && prices.Find("League","32") != null, "Cache not bounded");
}
{
    var reserved = Gate();
    using var backgroundPrice = reserved.BeginCheck(true, overlay:true);
    Assert(!backgroundPrice.Overlay, "Card background inherited the overlay target");
    using var page = await reserved.SendAsync("fetch", backgroundPrice, _ => Task.FromResult(Response("6:180:60","4:180:0")));
    Assert(reserved.Status().CardReadyAt > now.ToUnixTimeMilliseconds(), "Cards did not reserve two fetch slots");
    using var skip = await reserved.SendAsync("fetch", backgroundPrice, _ => throw new Exception("Cards consumed manual slots"));
}
using (var manualCard = gate.BeginCheck(false, cardPrice:true))
using (var automaticCard = gate.BeginCheck(true))
{
    foreach (var price in new[] { manualCard, automaticCard })
    {
        Assert(!Poe2TradeGate.StopAfterBatch(fetchRoot, price, ["vaal"]), "Cards lost currency fallback");
        Assert(Poe2TradeGate.StopAfterBatch(fetchRoot, price, ["vaal", "divine"]), "Cards fetched past usable quote");
        // Only a full read without one usable currency counts as an answer.
        Assert(Poe2TradeGate.NoCardPrice(price, 12, 12, true, ["vaal", "chance"]), "Odd currencies were not recognised");
        Assert(Poe2TradeGate.NoCardPrice(price, 12, 12, true, []), "Listings without a price were not recognised");
        Assert(!Poe2TradeGate.NoCardPrice(price, 12, 10, true, ["vaal"]), "A partial read counted as an answer");
        Assert(!Poe2TradeGate.NoCardPrice(price, 12, 12, false, []), "Sold listings counted as unpriced");
        Assert(!Poe2TradeGate.NoCardPrice(price, 0, 0, false, []), "An empty search counted as unpriced");
        foreach (var usable in new[] { "divine", "exalted", "chaos", "mirror" })
            Assert(!Poe2TradeGate.NoCardPrice(price, 12, 12, true, ["vaal", usable]), usable + " was ignored");
    }
}
using (var ordinary = gate.BeginCheck(false))
    Assert(!Poe2TradeGate.NoCardPrice(ordinary, 1, 1, true, ["vaal"]) && !Poe2TradeGate.NoCardPrice(null, 1, 1, true, []), "Only card checks look for this");
Assert(Poe2TradeGate.CountListings("""{"result":[null,{"listing":{"price":null}}]}""") == (2, true), "Wrong listing count");
Assert(Poe2TradeGate.CountListings("""{"result":[null,null]}""") == (2, false), "Sold listings were counted as listed");
Assert(Poe2TradeGate.CountListings("""{"error":{"code":1}}""") == (0, false), "An error was counted as listings");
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
using var availableExchange = await gate.SendAsync("exchange", null, Send);
Assert(availableExchange != null, "Independent exchange window blocked");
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
