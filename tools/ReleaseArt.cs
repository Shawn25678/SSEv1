using System.Reflection;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// Exercise the installed resources and the production index loader in a real
// file-origin WebView. All test progress is isolated from the player's account.
static class ReleaseArt
{
    [STAThread]
    static int Main(string[] args)
    {
        var exe = args[0];
        var dll = File.ReadAllBytes(args[1]);
        if (File.ReadAllBytes(exe).AsSpan().IndexOf(dll) < 0)
            throw new InvalidDataException("The checked assembly is not embedded in the setup payload.");
        using var icon = Icon.ExtractAssociatedIcon(exe) ?? throw new InvalidDataException("Missing application icon.");
        var asm = Assembly.Load(dll);
        var flags = BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic;
        object? Invoke(string type, string method, params object[] values) =>
            asm.GetType("ExileLedger." + type, true)!.GetMethod(method, flags)!.Invoke(null, values);
        var stage = Path.Combine(AppContext.BaseDirectory, "New player " + Guid.NewGuid().ToString("N"));
        var profile = Path.Combine(stage, "SSE");
        var www = Path.Combine(profile, "www");
        var cache = Path.Combine(www, "card-art");
        Environment.SetEnvironmentVariable("SSE_APPDATA", profile);
        if ((string?)Invoke("AppDataProfile", "DataPath") != profile || Directory.EnumerateFileSystemEntries(profile).Any())
            throw new InvalidOperationException("Expected a fresh isolated profile.");
        var index = (string)Invoke("TrackerWindow", "ExtractWebFiles")!;
        if (index != Path.Combine(www,"index.html") || Directory.Exists(cache))
            throw new InvalidOperationException("Unexpected page or existing artwork cache.");
        string LoadIndex() => (string)Invoke("CardMedia", "LoadIndex", cache)!;
        string Wrapper(string file, string mime)
        {
            using var stream = asm.GetManifestResourceStream("www.art." + file)!;
            var bytes = new byte[stream.Length];
            stream.ReadExactly(bytes);
            return "data:image/" + mime + ";base64," + Convert.ToBase64String(bytes);
        }

        using var form = new Form { ShowInTaskbar = false, Opacity = 0, Width = 1280, Height = 720 };
        var view = new WebView2 { Dock = DockStyle.Fill };
        form.Controls.Add(view);
        int exit = 1;
        form.Shown += async (_, _) =>
        {
            try
            {
                var options = "--mute-audio --disable-background-timer-throttling --disable-renderer-backgrounding";
                if (args[2] == "software") options += " --disable-gpu --disable-webgl";
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(stage,"browser"), new(options));
                await view.EnsureCoreWebView2Async(env);
                var web = view.CoreWebView2;
                web.Settings.AreDefaultScriptDialogsEnabled = false;
                web.NavigationStarting += (_, e) => e.Cancel = new Uri(e.Uri).LocalPath != index;
                await web.AddScriptToExecuteOnDocumentCreatedAsync("""
                    window.sseStartup={testerUnlocked:true,standalone:true,hasPoe2Items:false};
                    localStorage.setItem("poe2-exile-ledger-v1",JSON.stringify({
                      activeGame:"poe2",logs:[],poe2CardsEnabled:true,
                      poe2Cards:{elapsed:6000,packs:[{at:1,uniqueBox:{seed:233856}}]}
                    }));
                    """);
                string? manifest = null;
                web.WebMessageReceived += async (_, e) =>
                {
                    try
                    {
                        using var doc = JsonDocument.Parse(e.WebMessageAsJson);
                        var root = doc.RootElement;
                        if (!root.TryGetProperty("id", out var idProp)) return;
                        var id = idProp.GetString();
                        var type = root.GetProperty("type").GetString();
                        string? body = null;
                        if (type == "poe2-card-index")
                        {
                            if (new Uri(e.Source).LocalPath != index || !(bool)Invoke("TrackerWindow","BetaMessageAllowed",type,root)!)
                                throw new InvalidOperationException("Card index blocked in Cards mode.");
                            manifest = body = await Task.Run(LoadIndex);
                        }
                        else if (type == "poe2-unique-art")
                        {
                            var bytes = (byte[])Invoke("CardMedia","Artwork",root.GetProperty("hash").GetString()!)!;
                            body = JsonSerializer.Serialize(new { image = "data:image/webp;base64," + Convert.ToBase64String(bytes) });
                        }
                        else if (type == "poe2-pack-art")
                            body = JsonSerializer.Serialize(new { front = Wrapper("unique-pack-front.webp","webp"), back = Wrapper("unique-pack-back.jpg","jpeg") });
                        else if (type == "poe2-items") body = "{\"icons\":{},\"lore\":{}}";
                        web.PostWebMessageAsJson(JsonSerializer.Serialize(new { id, ok = body != null, body }));
                    }
                    catch (Exception error) { Console.Error.WriteLine(error); form.Close(); }
                };
                Task<string> Eval(string js) => web.ExecuteScriptAsync(js);
                async Task Wait(string condition)
                {
                    for (int i=0; i<150; ++i)
                    {
                        if (await Eval("!!(" + condition + ")") == "true") return;
                        await Task.Delay(100);
                    }
                    throw new TimeoutException("Missing release content: " + condition);
                }
                web.Navigate(new Uri(index).AbsoluteUri);
                await Wait("document.querySelector('[data-v-album]')");
                web.PostWebMessageAsJson("{\"type\":\"companion-visibility\",\"visible\":true}");
                if (manifest == null) throw new InvalidDataException("No catalogue.");
                var map = JsonSerializer.Deserialize<Dictionary<string,string>>(manifest)!;
                var hashes = map.Values.Distinct().ToArray();
                if (map.Count != 549 || map.Keys.Count(id=>id.StartsWith("currency-")) != 34 || hashes.Length != 537)
                    throw new InvalidDataException("Check the expected card and icon counts against the release catalogue.");
                var paths = Directory.GetFiles(www, "*", SearchOption.AllDirectories)
                    .Where(p => Path.GetExtension(p) is ".png" or ".jpg" or ".webp" or ".gif")
                    .Select(p => Path.GetRelativePath(www,p).Replace('\\','/')).ToArray();
                if (paths.Count(p=>p.StartsWith("rank-coins/shop-")) != 10) throw new InvalidDataException("Missing shop artwork.");
                await Eval("window.releaseAssets=" + JsonSerializer.Serialize(paths) + ";window.cardIndex=" + manifest);
                if (await Eval("SSEUniqueCatalog.length===515 && SSEUniqueCatalog.every(item=>Object.hasOwn(cardIndex,item.id))") != "true")
                    throw new InvalidDataException("Missing artwork IDs in the installed catalogue.");
                var scream = Path.Combine(cache, map["Screamcatcher"] + ".webp");
                if (args[2] == "fallback")
                {
                    // Simulate losing the file after initialisation, before first use.
                    File.Move(scream, Path.Combine(stage,"absent.webp"));
                    await Eval("window.lostArt='card-art/'+cardIndex.Screamcatcher+'.webp'");
                }
                await Eval("""
                    (async()=>{
                      const work=new Set([...releaseAssets,...Object.values(cardIndex).map(h=>"card-art/"+h+".webp")]);
                      const bad=[];
                      const load=async url=>{
                        const img=new Image(); img.src=url;
                        try{await img.decode(); if(!img.naturalWidth || !img.naturalHeight)bad.push(url);}
                        catch{bad.push(url);}
                      };
                      const urls=[...work].filter(url=>url!==window.lostArt);
                      for(let i=0;i<urls.length;i+=16)await Promise.all(urls.slice(i,i+16).map(load));
                      window.brokenImages=bad;
                    })()
                    """);
                await Wait("window.brokenImages");
                if (await Eval("brokenImages.length") != "0")
                    throw new InvalidDataException(await Eval("brokenImages.slice(0,5)"));

                // With this mock economy the first two items are Screamcatcher and Makoto.
                // Do not change the release scripts or intercept image URLs.
                await Eval("""
                    prices.league=leagueId();prices.fetchedAt=Date.now();prices.exaltedPerDivine=152;prices.chaosPerDivine=25;
                    prices.tables={UniqueWeapons:SSEUniqueCatalog.map(item=>({name:item.name,baseType:item.base,divine:.1,listings:32}))};
                    cardCacheReady(true);SSEVault.refresh(true);
                    window.pick=s=>document.querySelector(s);
                    window.readyArt=s=>{
                      const img=pick(s+" .uv-model img");
                      return img?.naturalWidth && img.getBoundingClientRect().width>0 && !pick(s+" .uv-unavailable:not([hidden])");
                    };
                    """);
                await Eval("pick('[data-stack-open]').click()");
                await Wait("pick('[data-v-packpicker]').open && !pick('[data-v-stashtear]').disabled");
                await Eval("pick('[data-v-stashtear]').click()");
                await Wait("pick('[data-v-tear]') && !pick('[data-v-tear]').disabled");
                await Eval("pick('[data-v-tear]').click()");
                await Wait("readyArt('.uv-pull:not(.departing)')");
                await Task.Delay(500);
                await Eval("pick('[data-v-nextcard]').click()");
                await Wait("readyArt('.uv-pull:not(.departing)[aria-label^=Screamcatcher]')");
                var shown = await Eval("pick('.uv-pull:not(.departing) .uv-model img').getAttribute('src')");
                var expected = args[2] == "fallback" ? "data:image/webp;base64," + Convert.ToBase64String(File.ReadAllBytes(Path.Combine(stage,"absent.webp")))
                    : "card-art/" + map["Screamcatcher"] + ".webp";
                if (JsonSerializer.Deserialize<string>(shown) != expected) throw new InvalidDataException("Wrong Screamcatcher art.");
                await Task.Delay(500);
                await Eval("pick('[data-v-nextcard]').click()");
                await Wait("readyArt('.uv-pull:not(.departing)[aria-label^=Makoto]')");
                shown = await Eval("pick('.uv-pull:not(.departing) .uv-model img').getAttribute('src')");
                if (JsonSerializer.Deserialize<string>(shown) != "card-art/" + map["Makoto"] + ".webp")
                    throw new InvalidDataException("Wrong Makoto art.");
                await Eval("pick('[data-v-skipcards]').click()");
                await Wait("document.querySelectorAll('.uv-pack-pick .uv-model img').length===11 && [...document.querySelectorAll('.uv-pack-pick .uv-model img')].every(i=>i.naturalWidth>0)");
                var orb = Path.Combine(cache, map["currency-divine"] + ".webp");
                if (args[2] != "fallback") File.Move(scream, Path.Combine(stage,"absent.webp"));
                File.WriteAllBytes(orb, new byte[new FileInfo(orb).Length]);
                if (await Task.Run(LoadIndex) != manifest) throw new InvalidDataException("Cache repair changed the index.");
                foreach (var key in hashes)
                {
                    var bytes = File.ReadAllBytes(Path.Combine(cache,key+".webp"));
                    if (Convert.ToHexString(SHA256.HashData(bytes))[..24].ToLowerInvariant() != key)
                        throw new InvalidDataException("Failed cache verification: " + key);
                }
                Console.WriteLine($"PASS {asm.GetName().Version} {args[2]}, WebView2 {env.BrowserVersionString}, {map.Count} IDs, {paths.Length} images, Screamcatcher and Makoto reveals, summary and cache repair.");
                exit = 0;
            }
            catch (Exception error) { Console.Error.WriteLine(error); }
            finally { form.Close(); }
        };
        Application.Run(form);
        return exit;
    }
}
