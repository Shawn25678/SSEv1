using System.Reflection;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// Exercise the installed resources and the production index loader in a real
// file-origin WebView. All test progress is isolated from the player's account.
static class ReleaseArt
{
    sealed class PreviewForm : Form
    {
        protected override bool ShowWithoutActivation => true;
    }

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
        if (asm.GetType("ExileLedger.TrackerWindow", true)!.GetMethod("DevVaalOrbs", flags) != null)
            throw new InvalidDataException("Local currency grant enabled in release.");
        var repair = args[2] == "repair";
        var stage = repair ? args[3] : Path.Combine(AppContext.BaseDirectory, "New player " + Guid.NewGuid().ToString("N"));
        var profile = Path.Combine(stage, "SSE");
        var www = Path.Combine(profile, "www");
        var cache = Path.Combine(www, "card-art");
        Environment.SetEnvironmentVariable("SSE_APPDATA", profile);
        if (repair)
        {
            if (!Directory.Exists(cache) || Path.GetDirectoryName(stage) != Path.TrimEndingDirectorySeparator(AppContext.BaseDirectory))
                throw new InvalidDataException("Not a disposable artwork profile.");
            Invoke("TrackerWindow", "ExtractWebFiles");
            return LoadIndex() == File.ReadAllText(Path.Combine(stage,"expected-index.json")) ? 0 : 1;
        }
        var startup = System.Diagnostics.Stopwatch.StartNew();
        if ((string?)Invoke("AppDataProfile", "DataPath") != profile || Directory.EnumerateFileSystemEntries(profile).Any())
            throw new InvalidOperationException("Expected a fresh isolated profile.");
        var accessType = asm.GetType("ExileLedger.FoundingTesterAccess",true)!;
        object Access() => Activator.CreateInstance(accessType,profile)!;
        void ExpectMode(bool standalone)
        {
            var access=Access();
            if ((bool)accessType.GetProperty("Standalone")!.GetValue(access)! != standalone ||
                (bool)accessType.GetProperty("Unlocked")!.GetValue(access)!)
                throw new InvalidDataException("Cards-only preference or tester isolation failed.");
        }
        ExpectMode(false);
        accessType.GetMethod("EnterCardsOnly")!.Invoke(Access(),null);
        ExpectMode(true);
        accessType.GetMethod("LeaveCardsOnly")!.Invoke(Access(),null);
        ExpectMode(false);
        File.WriteAllBytes(Path.Combine(profile,"standalone-beta.activation"),[1]);
        ExpectMode(true);
        accessType.GetMethod("LeaveCardsOnly")!.Invoke(Access(),null);
        ExpectMode(false);
        if (Directory.EnumerateFileSystemEntries(profile).Any())
            throw new InvalidDataException("Mode changes should not create tester credentials.");
        using (var doc=JsonDocument.Parse("{}"))
            foreach (var type in new[]{"hotkey","overlay-show","close-with-game","wealth-capture","cards-only"})
                if ((bool)Invoke("TrackerWindow","BetaMessageAllowed",type,doc.RootElement)!)
                    throw new InvalidDataException("Unexpected standalone permission: "+type);
        Console.WriteLine("PASS Cards-only switch, legacy preference, return, tester separation and restricted messages.");
        var index = (string)Invoke("TrackerWindow", "ExtractWebFiles")!;
        if (index != Path.Combine(www,"index.html") || Directory.Exists(cache))
            throw new InvalidOperationException("Unexpected page or existing artwork cache.");
        string LoadIndex() => (string)Invoke("CardMedia", "LoadIndex", cache)!;
        var extractMs = startup.ElapsedMilliseconds;
        string Wrapper(string file, string mime)
        {
            using var stream = asm.GetManifestResourceStream("www.art." + file)!;
            var bytes = new byte[stream.Length];
            stream.ReadExactly(bytes);
            return "data:image/" + mime + ";base64," + Convert.ToBase64String(bytes);
        }

        using var form = new PreviewForm { ShowInTaskbar = false, Opacity = 0, Width = 1280, Height = 720 };
        var view = new WebView2 { Dock = DockStyle.Fill };
        form.Controls.Add(view);
        int exit = 1;
        form.Shown += async (_, _) =>
        {
            try
            {
                var options = "--mute-audio --disable-background-timer-throttling --disable-renderer-backgrounding --disable-background-networking --disable-sync --no-proxy-server --host-resolver-rules=\"MAP * ~NOTFOUND\"";
                if (args[2] == "software") options += " --disable-gpu --disable-webgl";
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(stage,"browser"), new(options));
                await view.EnsureCoreWebView2Async(env);
                var web = view.CoreWebView2;
                // Keep keyboard focus inside the test page even if another
                // window is active. Do not activate the hidden preview form.
                await web.CallDevToolsProtocolMethodAsync("Emulation.setFocusEmulationEnabled", """{"enabled":true}""");
                web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
                web.WebResourceRequested += (_, e) =>
                {
                    if (new Uri(e.Request.Uri).Scheme is "http" or "https")
                        e.Response = env.CreateWebResourceResponse(null, 403, "Offline", "");
                };
                web.Settings.AreDefaultScriptDialogsEnabled = false;
                var cardsPage = Path.Combine(www, "cards.html");
                web.NavigationStarting += (_, e) => e.Cancel = new Uri(e.Uri).LocalPath != index && new Uri(e.Uri).LocalPath != cardsPage;
                await web.AddScriptToExecuteOnDocumentCreatedAsync("""
                    window.releaseErrors=[];
                    addEventListener('error',e=>releaseErrors.push(e.message));
                    addEventListener('unhandledrejection',e=>releaseErrors.push(String(e.reason)));
                    window.sseStartup={testerUnlocked:false,standalone:true,hasPoe2Items:false,devVaalOrbs:1};
                    if(location.pathname.endsWith("cards.html")){
                      window.cardCacheReady=()=>{};
                      localStorage.setItem("sse-cards-v1",JSON.stringify({sseCardBackup:1,poe2Cards:{elapsed:6000,packs:[{at:1,uniqueBox:{seed:385848}}]}}));
                    }else localStorage.setItem("poe2-exile-ledger-v1",JSON.stringify({
                      activeGame:"poe2",logs:[],poe2CardsEnabled:true,
                      poe2Cards:{elapsed:6000,packs:[{at:1,uniqueBox:{seed:385848}}]}
                    }));
                    """);
                string? manifest = null;
                web.WebMessageReceived += async (_, e) =>
                {
                    try
                    {
                        using var doc = JsonDocument.Parse(e.WebMessageAsJson);
                        var root = doc.RootElement;
                        if (root.GetProperty("type").GetString() == "cards-link")
                        {
                            // The part of SSE the game talks to: settings, prices and "show the table".
                            if (new Uri(e.Source).LocalPath == cardsPage && root.GetProperty("msg").TryGetProperty("ready", out JsonElement ready))
                                web.PostWebMessageAsJson("""
                                    {"type":"cards-link","msg":{"settings":{"game":"poe2","enabled":true,"league":"Standard"},"visible":true,
                                    "trade":{"fresh":true,"start":0,"automatic":0,"manual":0,"revision":1},"show":true}}
                                    """);
                            return;
                        }
                        if (!root.TryGetProperty("id", out var idProp)) return;
                        var id = idProp.GetString();
                        var type = root.GetProperty("type").GetString();
                        string? body = null;
                        if (type == "poe2-card-index")
                        {
                            if (new Uri(e.Source).LocalPath != cardsPage || !(bool)Invoke("TrackerWindow","CardsMessageAllowed",type)!)
                                throw new InvalidOperationException("Card index blocked in Cards mode.");
                            var timer = System.Diagnostics.Stopwatch.StartNew();
                            manifest = body = await Task.Run(LoadIndex);
                            Console.WriteLine($"PROFILE {args[2]} extract {extractMs} ms, card index {timer.ElapsedMilliseconds} ms");
                        }
                        else if (type == "poe2-unique-art")
                        {
                            var bytes = (byte[])Invoke("CardMedia","Artwork",root.GetProperty("hash").GetString()!)!;
                            body = JsonSerializer.Serialize(new { image = "data:image/webp;base64," + Convert.ToBase64String(bytes) });
                        }
                        else if (type == "poe2-pack-art" && root.TryGetProperty("preview",out var preview) && preview.GetString()=="cow")
                            body = JsonSerializer.Serialize(new { panel=Wrapper("unique-vault-cow-panel.webp","webp"),
                                frame=Wrapper("unique-vault-cow-frame.webp","webp"), crest=Wrapper("unique-vault-cow-crest.webp","webp") });
                        else if (type == "poe2-pack-art")
                            body = JsonSerializer.Serialize(new { front = Wrapper("unique-pack-front.webp","webp"), back = Wrapper("unique-pack-back.jpg","jpeg") });
                        else if (type == "poe2-items") body = "{\"icons\":{},\"lore\":{}}";
                        web.PostWebMessageAsJson(JsonSerializer.Serialize(new { id, ok = body != null, body }));
                    }
                    catch (Exception error) { Console.Error.WriteLine(error); form.Close(); }
                };
                Task<string> Eval(string js) => web.ExecuteScriptAsync(js);
                bool previews=args.Length>3 && args[3].Length>0 && args[2]!="fallback";
                async Task Capture(string name)
                {
                    if (!previews) return;
                    await Task.Delay(300);
                    // A 3D card hides its flat one, so it must really be on the stage.
                    if (await Eval("[...document.querySelectorAll('[data-solid]')].every(e=>e.querySelector('.uv-solid'))") != "true")
                        throw new Exception($"The card is missing from {name}");
                    using var file=File.Create(Path.Combine(args[3],$"{args[2]}-{name}.png"));
                    await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
                }
                async Task<Bitmap> Frame()
                {
                    await Task.Delay(150);
                    using var bytes=new MemoryStream();
                    await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,bytes);
                    bytes.Position=0;
                    using var frame=new Bitmap(bytes);
                    return new Bitmap(frame);
                }
                // A loaded image can still be completely covered by an opaque CSS finish.
                // Compare the actual art window with and without its subject in software.
                async Task VerifyFallbackArt(string host="[data-v-stage]")
                {
                    var bounds=await Eval($$"""
                        (()=>{
                          const subject=pick('{{host}} .uv-card .uv-subject');
                          const r=subject.getBoundingClientRect();
                          return [r.left/innerWidth,r.top/innerHeight,r.right/innerWidth,r.bottom/innerHeight];
                        })()
                        """);
                    var r=JsonSerializer.Deserialize<double[]>(bounds)!;
                    using var normal=await Frame();
                    await Eval($"pick('{host} .uv-subject').style.visibility='hidden'");
                    using var hidden=await Frame();
                    await Eval($"pick('{host} .uv-subject').style.removeProperty('visibility')");
                    int changed=0;
                    for (int y=(int)(r[1]*normal.Height); y<r[3]*normal.Height; y+=2)
                    for (int x=(int)(r[0]*normal.Width); x<r[2]*normal.Width; x+=2)
                    {
                        var a=normal.GetPixel(x,y);
                        var b=hidden.GetPixel(x,y);
                        if (Math.Abs(a.R-b.R)+Math.Abs(a.G-b.G)+Math.Abs(a.B-b.B)>45) changed++;
                    }
                    if (changed<100) throw new InvalidDataException("Foil covers the card illustration.");
                }
                async Task Wait(string condition)
                {
                    for (int i=0; i<150; ++i)
                    {
                        if (await Eval("!!(" + condition + ")") == "true") return;
                        await Task.Delay(100);
                    }
                    throw new TimeoutException("Missing release content: " + condition);
                }
                async Task OpenFromStash(string product)
                {
                    // A screenshot taken after the GPU finishes misses a flash of
                    // unprinted art. Sample the very first opening frame instead.
                    await Wait($"pick('[data-v-packmodel] .uv-foil-front .uv-table-print')?.naturalWidth && pick('[data-v-packmodel] .uv-table-print').src.endsWith('/shop-{product}.png')");
                    await Eval("""
                        window.firstWrapper=null;
                        pick('[data-v-stashtear]').click();
                        requestAnimationFrame(()=>{
                          const wrap=pick('[data-v-ripper]');
                          const face=wrap?.querySelector('.uv-foil-front .uv-table-print');
                          const mesh=wrap?.querySelector('.uv-sleeve');
                          const drawn=wrap?.classList.contains('has-sleeve') ? mesh?.width && mesh?.height :
                            face && getComputedStyle(face).visibility==='visible' && face.getBoundingClientRect().width>0;
                          window.firstWrapper=drawn && face?.complete && face.naturalWidth ? face.src.split('/').pop() : 'missing';
                        });
                        """);
                    await Wait("window.firstWrapper");
                    Console.WriteLine($"NOTE {product} wrapper {await Eval("firstWrapper")}, 3D {await Eval("!!window.SSETable?.ready")}");
                }
                web.Navigate(new Uri(index).AbsoluteUri);
                await Wait("document.body.classList.contains('cards-only') && [...document.querySelectorAll('.menu-nav [data-view]')].every(el=>['cards','settings'].includes(el.dataset.view))");
                web.PostWebMessageAsJson("{\"type\":\"companion-visibility\",\"visible\":true}");
                web.Navigate(new Uri(cardsPage).AbsoluteUri);
                await Wait("location.pathname.endsWith('cards.html') && document.querySelector('[data-v-latch]')");
                if (manifest == null) throw new InvalidDataException("No catalogue.");
                var map = JsonSerializer.Deserialize<Dictionary<string,string>>(manifest)!;
                var hashes = map.Values.Distinct().ToArray();
                if (map.Count != 560 || map.Keys.Count(id=>id.StartsWith("currency-")) != 34 || hashes.Length != 548)
                    throw new InvalidDataException("Check the expected card and icon counts against the release catalogue.");
                var paths = Directory.GetFiles(www, "*", SearchOption.AllDirectories)
                    .Where(p => Path.GetExtension(p) is ".png" or ".jpg" or ".webp" or ".gif")
                    .Select(p => Path.GetRelativePath(www,p).Replace('\\','/')).ToArray();
                if (paths.Count(p=>p.StartsWith("rank-coins/shop-")) != 11) throw new InvalidDataException("Missing shop artwork.");
                await Eval("window.releaseAssets=" + JsonSerializer.Serialize(paths) + ";window.cardIndex=" + manifest);
                if (await Eval("SSEUniqueCatalog.length===526 && SSEUniqueCatalog.every(item=>Object.hasOwn(cardIndex,item.id))") != "true")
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
                await Wait("pick('.uv-shelf-list').hidden && pick('[data-v-packmodel] .uv-ripper').clientHeight>240");
                await Capture("stash-single");
                await Eval("window.flipPack=()=>pick('[data-v-packmodel] .uv-ripper').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'})); flipPack()");
                await Wait("pick('[data-v-packmodel] .show-back')");
                await Task.Delay(500);
                await Capture("stash-odds");
                await OpenFromStash("standard");
                await Wait("pick('[data-v-tear]') && !pick('[data-v-tear]').disabled");
                await Eval("pick('[data-v-tear]').click()");
                await Wait("readyArt('.uv-pull:not(.departing)')");
                await Task.Delay(1500);
                await Eval("pick('[data-v-nextcard]').click()");
                await Wait("readyArt('.uv-pull:not(.departing)[aria-label^=Screamcatcher]')");
                var shown = await Eval("pick('.uv-pull:not(.departing) .uv-model img').getAttribute('src')");
                var expected = args[2] == "fallback" ? "data:image/webp;base64," + Convert.ToBase64String(File.ReadAllBytes(Path.Combine(stage,"absent.webp")))
                    : "card-art/" + map["Screamcatcher"] + ".webp";
                if (JsonSerializer.Deserialize<string>(shown) != expected) throw new InvalidDataException("Wrong Screamcatcher art.");
                await Task.Delay(500);
                await Capture("screamcatcher");
                await Eval("pick('[data-v-nextcard]').click()");
                await Wait("readyArt('.uv-pull:not(.departing)[aria-label^=Makoto]')");
                shown = await Eval("pick('.uv-pull:not(.departing) .uv-model img').getAttribute('src')");
                if (JsonSerializer.Deserialize<string>(shown) != "card-art/" + map["Makoto"] + ".webp")
                    throw new InvalidDataException("Wrong Makoto art.");
                await Eval("pick('[data-v-skipcards]').click()");
                await Wait("document.querySelectorAll('.uv-pack-pick .uv-model img').length===11 && [...document.querySelectorAll('.uv-pack-pick .uv-model img')].every(i=>i.naturalWidth>0)");
                await Capture("pack-summary");
                await Eval("pick('[data-v-done]').click()");
                await Wait("!pick('[data-v-main]').hidden");
                await Eval("""
                    window.testIds=['Beiras_Anguish','Apron_of_Emiran','Ezomyte_Peak','Atziris_Splendour','Kaoms_Roots','The_Flesh_Poppet','Headhunter','currency-mirror'];
                    window.outcomeSeed=kind=>{let s=1;while(SSECardLogic.vaalOutcome(s)!==kind)s++;return s};
                    state.poe2Cards.slots={};
                    state.poe2Cards.packs=testIds.map((item,i)=>{
                      const finish=i===5?'holo':i===6?'gold':'standard';
                      const box={seed:501+i,item,finish,foil:finish!=='standard'};
                      if(i===7)box.purchase={type:'currency'};
                      if(i===0 || i>=5)box.worth=0;
                      else box.vaal={seed:outcomeSeed('foil'),result:{item,finish:'corrupted',foil:true,corrupted:true,seed:43+i}};
                      state.poe2Cards.slots[i]=item+'/'+(box.vaal?'corrupted':finish);
                      return {at:i+1,uniqueBox:box};
                    });
                    SSEVault.refresh(true);
                    window.inspectSlot=i=>pick('[data-pocket="'+i+'"]').click();
                    inspectSlot(0);
                    """);
                await Wait("!pick('[data-v-vaal]').disabled && readyArt('[data-v-stage]')");
                await Eval("""
                    window.dragVaal=()=>{
                      const dt=new DataTransfer();
                      let ghost;
                      dt.setDragImage=(image,x,y)=>{ghost=image};
                      pick('[data-v-vaal]').dispatchEvent(new DragEvent('dragstart',{dataTransfer:dt,cancelable:true}));
                      if(!(ghost instanceof HTMLCanvasElement))return false;
                      const pixels=ghost.getContext('2d').getImageData(0,0,ghost.width,ghost.height).data;
                      const alpha=(x,y)=>pixels[4*(y*ghost.width+x)+3];
                      if([0,45].some(x=>[0,45].some(y=>alpha(x,y)>0)) || alpha(23,23)<128)throw Error('Bad drag image');
                      const random=crypto.getRandomValues;
                      try {
                        crypto.getRandomValues=a=>{a[0]=outcomeSeed('none');return a};
                        pick('[data-v-stage]').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,cancelable:true}));
                      } finally {crypto.getRandomValues=random}
                      return true;
                    };
                    """);
                await Task.Delay(500);
                var drag = await Eval("(()=>{try{return dragVaal()}catch(e){return String(e)}})()");
                if (drag!="true") throw new InvalidDataException("Vaal drag failed: "+drag);
                await Wait("pick('[data-v-forgeresult]').textContent.includes('Nothing happened') && pick('[data-v-orbcount]').textContent==='0' && !pick('[data-v-stage]').hasAttribute('data-turning')");
                await Capture("vaal-none");
                var expectWebGL=args[2]!="software" && await Eval("!!document.createElement('canvas').getContext('webgl2')")=="true";
                for (int slot=0; slot<8; slot++)
                {
                    if (slot>0) await Eval($"pick('[data-v-back]').click();inspectSlot({slot})");
                    await Wait($"pick('[data-v-stage]').dataset.uvId===testIds[{slot}] && readyArt('[data-v-stage]')");
                    if (slot<5)
                    {
                        var mark=slot==0?"Corrupted":"Corrupted Foil";
                        await Wait($"[...document.querySelectorAll('[data-v-stage] .uv-corruption')].some(m=>m.textContent==='{mark}' && getComputedStyle(m).color==='rgb(255, 73, 67)' && m.clientWidth)");
                    }
                    else await Wait("!pick('[data-v-stage] .uv-corruption')");
                    await Wait("""
                        (face=>{
                          const stones=face.querySelectorAll('.uv-jewels b');
                          const fire=i=>getComputedStyle(stones[i]).getPropertyValue('--fire').trim();
                          const enamel=getComputedStyle(face.querySelector('.uv-crown'),'::after');
                          const blended=enamel.backgroundImage.startsWith('linear-gradient') && enamel.backgroundRepeat==='no-repeat';
                          if(!face.querySelector('.uv-corruption'))return !blended && fire(0)===fire(2);
                          const name=getComputedStyle(face.querySelector('.uv-crown>span'));
                          const readable=matchMedia('(forced-colors: active)').matches ||
                            (name.backgroundClip.includes('text') && name.backgroundImage.includes('linear-gradient'));
                          return blended && readable && fire(0)==='#ff3426' &&
                            fire(2)===getComputedStyle(face).getPropertyValue('--ink-high').trim();
                        })(pick('[data-v-stage] .uv-card'))
                        """);
                    if (slot>0)
                    {
                        // Only Vaal lacquer has the diagonal reflection. Keep the
                        // original light on Holofoil, Special and Mirror prints.
                        var light=slot<5?"linear-gradient":"radial-gradient";
                        await Wait($"getComputedStyle(pick('[data-v-stage] .uv-prism')).backgroundImage.startsWith('{light}')");
                        if (slot<5)
                            await Wait("""
                                (seal=>getComputedStyle(seal).backgroundImage.includes('item-header-symbol-vaal.png') &&
                                  getComputedStyle(seal,'::after').backgroundImage===getComputedStyle(seal).backgroundImage
                                )(pick('[data-v-stage] .uv-vaal-seal'))
                                """);
                        else await Wait("!pick('[data-v-stage] .uv-vaal-seal')");
                        if (expectWebGL)
                            await Wait("pick('[data-v-stage] .uv-card.uv-printed')");
                    }
                    if (slot>0 && args[2]=="software")
                    {
                        await Wait("""
                            (()=>{
                              const card=pick('[data-v-stage] .uv-card');
                              const subject=getComputedStyle(card.querySelector('.uv-subject'));
                              return subject.visibility==='visible' &&
                                (card.dataset.print==='holo' || +subject.zIndex>+getComputedStyle(card.querySelector('.uv-engrave')).zIndex);
                            })()
                            """);
                        await VerifyFallbackArt();
                    }
                    if (slot==3)
                    {
                        // Hold the last tilt after a sweep. The focus edge belongs to
                        // each moving face and the seal must go dark even before exit.
                        await Eval("""
                            window.foilStage=pick('[data-v-stage]');
                            foilStage.focus({preventScroll:true});
                            window.sealLight=()=>Number(getComputedStyle(foilStage.querySelector('.uv-vaal-seal'),'::after').opacity);
                            window.moveFoil=x=>{
                              const r=foilStage.getBoundingClientRect();
                              foilStage.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'mouse',
                                clientX:r.left+x*r.width,clientY:r.top+.29*r.height}));
                            };
                            """);
                        await Wait("""
                            foilStage.matches(':focus-visible') && getComputedStyle(foilStage).outlineStyle==='none' &&
                            ['.uv-card','.uv-verso'].every(sel=>{
                              const style=getComputedStyle(foilStage.querySelector('.uv-turn > '+sel));
                              return style.outlineStyle==='solid' && parseFloat(style.outlineOffset)<=0;
                            }) && sealLight()===0
                            """);
                        await Capture("seal-rest");
                        if (await Eval("matchMedia('(prefers-reduced-motion: no-preference)').matches")=="true")
                        {
                            await Eval("""
                                const startSweep=performance.now();
                                function sweep(now){
                                  moveFoil(.5+.36*Math.sin((now-startSweep)/160));
                                  window.foilFrame=requestAnimationFrame(sweep);
                                }
                                window.foilFrame=requestAnimationFrame(sweep);
                                """);
                            await Wait("sealLight()>0 && getComputedStyle(foilStage.querySelector('.uv-holder')).transform!=='none'");
                            await Capture("seal-moving");
                            await Eval("cancelAnimationFrame(foilFrame);moveFoil(.89)");
                            await Wait("!foilStage.hasAttribute('data-glint') && sealLight()===0 && getComputedStyle(foilStage.querySelector('.uv-holder')).transform!=='none'");
                            await Capture("seal-held");
                            await Eval("foilStage.dispatchEvent(new PointerEvent('pointerout',{bubbles:true,pointerType:'mouse'}))");
                            await Wait("sealLight()===0 && getComputedStyle(foilStage.querySelector('.uv-holder')).transform==='none'");
                            await Capture("seal-exit");
                        }
                    }
                    if (previews)
                    {
                        foreach (var x in new[]{.5,.16,.84})
                        {
                            await Eval("(()=>{const s=pick('[data-v-stage]'),r=s.getBoundingClientRect();s.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'mouse',clientX:r.left+r.width*"+x.ToString(System.Globalization.CultureInfo.InvariantCulture)+",clientY:r.top+r.height*.36}))})()");
                            await Capture($"{slot}-{(int)(100*x)}");
                        }
                    }
                }
                Console.WriteLine("Foil WebGL print active: "+await Eval("!!pick('[data-v-stage] .uv-card.uv-printed')"));
                await Eval("pick('[data-v-sleevetab]').click()");
                await Wait("!pick('[data-v-rack]').hidden");
                await Capture("sleeves");
                await Eval("pick('[data-v-inspecttab]').click()");
                Console.WriteLine("PASS transparent Vaal drag image, no-change drop, Corrupted, ordinary, Special and Mirror Foils.");
                await Eval("pick('[data-v-back]').click();state.poe2SmoothTurns=true");
                await Wait("!pick('[data-v-main]').hidden && !pick('[data-v-bookworth]').hidden");
                await Eval("""
                    window.monthPreview=month=>{
                      const original=Date.prototype.getMonth;
                      try{Date.prototype.getMonth=()=>month;SSEVault.refresh(true)}
                      finally{Date.prototype.getMonth=original}
                    };
                    monthPreview(9);
                    """);
                await Wait("!pick('.uv-bough').clientWidth && !pick('.uv-ornament').clientWidth");
                await Capture("binder-ordinary");
                await Eval("monthPreview(11)");
                await Wait("pick('.uv-bough').clientWidth && getComputedStyle(pick('.uv-bough')).pointerEvents==='none'");
                await Eval("""
                    window.worthAtFoot=()=>{
                      const tab=pick('[data-v-bookworth]'),b=tab.getBoundingClientRect();
                      return !tab.hidden && !tab.closest('[data-v-sheets]') && Math.abs(b.left+b.width/2-innerWidth/2)<9 &&
                        b.bottom<=innerHeight && b.bottom>innerHeight-48;
                    };
                    """);
                await Wait("worthAtFoot()");
                await Capture("binder-open");
                await Eval("""
                    window.ornaments=[...document.querySelectorAll('.uv-ornament')];
                    window.hitTarget=el=>{
                      const r=el.getBoundingClientRect();
                      return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
                    };
                    """);
                await Wait("ornaments.length===2 && ornaments.every(hitTarget) && hitTarget(pick('[data-v-latch]')) && hitTarget(pick('[data-v-deck]'))");
                await Eval("""
                    window.previewSwing=()=>{
                      for (const button of ornaments) {
                        button.click();
                        for(const animation of button.nextElementSibling.getAnimations({subtree:true})){
                          animation.pause();
                          animation.currentTime=280;
                        }
                      }
                    };
                    // The running clock advances independently of the ornament.
                    window.collectionSnapshot=()=>JSON.stringify(state.poe2Cards,(key,value)=>key==='elapsed'?undefined:value);
                    window.cardState=collectionSnapshot();
                    previewSwing();
                    """);
                await Wait("ornaments.every(b=>b.nextElementSibling.getAnimations({subtree:true}).length>0)");
                if (await Eval("!matchMedia('(prefers-reduced-motion: reduce)').matches && !state.poe2ReducedEffects")=="true")
                {
                    await Wait("[...document.querySelectorAll('.uv-pendant')].every(g=>getComputedStyle(g).transform!=='none')");
                    await Capture("christmas-swing");
                }
                await Eval("window.originalEffects=state.poe2ReducedEffects;state.poe2ReducedEffects=true;previewSwing()");
                await Wait("[...document.querySelectorAll('.uv-pendant')].every(g=>getComputedStyle(g).transform==='none' && getComputedStyle(g).filter.includes('brightness'))");
                await Eval("state.poe2ReducedEffects=originalEffects;ornaments.forEach(b=>b.nextElementSibling.getAnimations({subtree:true}).forEach(a=>a.play()))");
                await Wait("ornaments.every(b=>!b.nextElementSibling.getAnimations({subtree:true}).length) && cardState===collectionSnapshot()");
                Console.WriteLine("PASS Christmas ornaments, reduced effects, binder controls and unchanged collection.");
                await Eval("pick('[data-v-deck]').click()");
                await Wait("pick('[data-v-reviewstash]')?.clientWidth");
                await Capture("empty-cards");
                await Eval("pick('[data-v-reviewstash]').click()");
                await Wait("pick('[data-v-cancelstash]').closest('dialog').open");
                await Eval("pick('[data-v-cancelstash]').click();pick('[data-v-findpacks]').click()");
                await Wait("pick('[data-v-shop]').open && pick('[data-v-stock] .uv-product-art')?.clientWidth");
                await Capture("shop");
                await Wait("!document.getAnimations().some(a=>a.playState==='running' && /^tester-(gold-|tab-ripple|sigil-shimmer)/.test(a.animationName))");
                await Wait("!pick('[data-v-shopnav] [data-v-odds]') && pick('[data-v-shoptools] [data-v-odds]').textContent==='Drop rates'");
                await Eval("window.cowBefore=collectionSnapshot();pick('[data-v-odds]').click()");
                await Wait("!pick('[data-v-rates]').hidden && document.querySelectorAll('[data-rate-pack]').length===7 && !pick('[data-rate-pack=jester]')");
                await Eval("pick('[data-v-return]').click()");
                await Wait("pick('[data-v-shop]').open && pick('[data-inspect-pack=cow]')");
                await Eval("pick('[data-inspect-pack=cow]').click();pick('[data-v-productrates]').click()");
                await Wait("!pick('[data-v-rates]').hidden && pick('[data-rate-pack=cow]').getAttribute('aria-pressed')==='true'");
                await Eval("pick('[data-v-return]').click()");
                await Wait("pick('[data-v-shop]').open && pick('[data-inspect-pack=cow]')");
                await Eval("pick('[data-inspect-pack=cow]').click();pick('[data-v-cowopen]').click()");
                await Eval("""
                    window.cowSerial=mark=>{
                      const number=pick('[data-v-cowsample] .uv-number');
                      return number?.querySelector('span')?.textContent==='VF' &&
                        number.querySelector('b')?.textContent===mark && number.querySelector('i')?.textContent==='/' &&
                        number.lastChild.textContent==='528' && number.nextElementSibling?.textContent==='1st Edition · 2026';
                    };
                    """);
                await Wait("pick('[data-v-cow]').open && hitTarget(pick('[data-v-cowflip]')) && cowSerial('401')");
                if (expectWebGL) await Wait("pick('[data-v-cowsample] .uv-printed')");
                await Eval("""
                    window.cowImage=()=>pick('[data-v-cowsample] canvas').toDataURL();
                    window.cowName=()=>getComputedStyle(pick('[data-v-cowsample] .uv-crown>span'));
                    window.nameRest=cowName().backgroundPosition;
                    window.cowFrame=()=>{
                      const face=pick('[data-v-cowsample] .uv-card');
                      const ink=(selector,property)=>getComputedStyle(face.querySelector(selector)).getPropertyValue(property);
                      return JSON.stringify([face.dataset.faction,ink('.uv-jewels','--stone'),ink('.uv-jewels','--fire'),
                        ink('.uv-credit','--metal-ink'),ink('.uv-type-line','color'),getComputedStyle(face.querySelector('.uv-crown'),'::after').backgroundImage]);
                    };
                    window.firstFrame=cowFrame();
                    if(pick('[data-v-cowmotion]').textContent==='Animate bats')pick('[data-v-cowmotion]').click();
                    window.cowStill=cowImage();
                    """);
                await Wait("cowImage()!==cowStill");
                await Wait("cowName().color==='rgb(255, 64, 61)' && cowName().backgroundClip.includes('text')");
                await Wait("pick('[data-v-cowpack] .uv-foil-front .uv-table-print')?.naturalWidth===544");
                if (expectWebGL) await Wait("pick('[data-v-cowpack] .has-sleeve')");
                if (expectWebGL) await Wait("!pick('[data-v-cowpack]').getAnimations({subtree:true}).some(a=>a.animationName==='uv-foilcatch')");
                await Capture("bloodmoon");
                await Eval("""
                    window.frameTimes=[];
                    requestAnimationFrame(function sample(t){
                      frameTimes.push(t);
                      if(frameTimes.length<41) requestAnimationFrame(sample);
                    });
                    """);
                await Wait("frameTimes.length===41");
                Console.WriteLine("PROFILE CoW preview intervals (ms) "+await Eval("""
                    (a=>({median:a[19],p95:a[37],max:a[39]}))(frameTimes.slice(1).map((t,i)=>+(t-frameTimes[i]).toFixed(1)).sort((a,b)=>a-b))
                    """));
                await Eval("pick('[data-v-cowcenter]').click()");
                await Wait("pick('[data-v-cowsample]').hidden && (r=>Math.abs(r.x+r.width/2-innerWidth/2)<3)(pick('[data-v-cowpack] .uv-ripper').getBoundingClientRect())");
                await Capture("cow-center");
                await Eval("pick('[data-v-cowcenter]').click()");
                await Eval("pick('[data-v-cowmotion]').click();window.cowStill=cowImage()");
                await Task.Delay(220);
                await Wait("cowImage()===cowStill");
                if (await Eval("!matchMedia('(prefers-reduced-motion: reduce)').matches && !state.poe2ReducedEffects")=="true")
                {
                    await Eval("""
                        window.tiltCow=(x,y)=>{const host=pick('[data-v-cowsample]'),r=host.getBoundingClientRect();
                          host.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+x*r.width,clientY:r.top+y*r.height}));
                        };
                        window.cowSky=pick('[data-v-cowsample]').bloodmoon;
                        window.skyImage=()=>cowSky.canvas.toDataURL();
                        window.levelSky=skyImage();
                        window.cowPixels=()=>{
                          const c=pick('[data-v-cowsample] canvas');
                          return c.getContext('2d').getImageData(0,0,c.width,c.height).data;
                        };
                        window.levelPrint=cowPixels();
                        window.enteredGently=false;
                        tiltCow(.84,.28);
                        requestAnimationFrame(()=>{window.enteredGently=cowSky.x>0 && cowSky.x<.3});
                        """);
                    await Wait("enteredGently && cowSky.x>.66 && cowImage()!==cowStill && skyImage()!==levelSky");
                    await Capture("bloodmoon-tilt");
                    await Eval("window.leftSky=skyImage();tiltCow(.16,.72)");
                    await Wait("cowSky.x<-.66 && skyImage()!==leftSky && skyImage()!==levelSky");
                    await Wait("cowName().backgroundPosition!==nameRest");
                    await Capture("bloodmoon-opposite");
                    await Eval("""
                        const beforeLeave=cowSky.x;
                        window.leftGently=false;
                        pick('[data-v-cowsample]').dispatchEvent(new PointerEvent('pointerleave'));
                        // A high-refresh display may only advance a few percent on this frame.
                        requestAnimationFrame(()=>{window.leftGently=cowSky.x<beforeLeave*.5 && cowSky.x>beforeLeave});
                        """);
                    await Wait("leftGently && cowSky.x===0 && cowSky.y===0");
                    await Wait("skyImage()===levelSky");
                    // GPU readback of the finished print can round a few channels by one.
                    await Wait("""
                        (pixels=>{
                          let changed=0;
                          return pixels.length===levelPrint.length && pixels.every((v,i)=>
                            v===levelPrint[i] || (Math.abs(v-levelPrint[i])===1 && ++changed<=pixels.length*.0001));
                        })(cowPixels())
                        """);
                }
                if (!expectWebGL) await VerifyFallbackArt("[data-v-cowsample]");
                await Eval("pick('[data-v-cowflip]').click();pick('[data-v-cownext]').click()");
                await Wait("pick('[data-v-cowpack] .show-back') && cowSerial('025')");
                await Wait("cowFrame()===firstFrame && JSON.parse(firstFrame)[0]==='bloodmoon' && JSON.parse(firstFrame)[1]==='#f43132'");
                await Task.Delay(410);
                await Capture("bloodmoon-back");
                if (!expectWebGL) await VerifyFallbackArt("[data-v-cowsample]");
                await Eval("pick('[data-v-cowclose]').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
                await Wait("!pick('[data-v-cow]').open && !pick('[data-v-cowsample] canvas') && pick('[data-v-shop]').open");
                await Wait("collectionSnapshot()===cowBefore");
                Console.WriteLine("PASS CoW preview, Bloodmoon motion and pause, VF401, VF025 and unchanged Cards data.");
                await Eval("pick('[data-v-odds]').click()");
                await Wait("!pick('[data-v-rates]').hidden && document.querySelectorAll('[data-rate-pack]').length===7 && !pick('[data-rate-pack=jester]')");
                foreach (var pack in new[]{"standard","celestial","eclipse","currency","mirror","cow","booster"})
                {
                    await Eval($"pick('[data-rate-pack={pack}]').click()");
                    await Wait($"pick('[data-rate-pack={pack}]').getAttribute('aria-pressed')==='true' && !pick('[data-v-rates] details[open]')");
                    // This fixture has no complete currency list or items worth 5 Div.
                    if (pack=="currency" || pack=="mirror")
                    {
                        await Wait("!pick('[data-v-highlights]').children.length && pick('[data-v-ratedetails]').hidden && pick('[data-v-ratefinish]').textContent.includes('Waiting')");
                        continue;
                    }
                    await Wait("pick('[data-v-highlights]').children.length===2 && !pick('[data-v-ratedetails]').hidden");
                    await Eval("pick('[data-v-ratedetails] summary').click()");
                    await Wait("pick('[data-v-bands] table').clientWidth>0");
                }
                await Eval("pick('[data-v-return]').click()");
                await Wait("pick('[data-v-shop]').open");
                Console.WriteLine("PASS pack summaries, details and missing-price states.");
                await Eval("pick('[data-v-shopclose]').click();pick('[data-v-stashclose]').click();pick('[data-v-journal]').click();pick('[data-journal-tab=history]').click()");
                await Wait("document.querySelectorAll('#uv-journal li.is-estimated .uv-price-note').length===4 && pick('#uv-journal li:not(.is-estimated)')");
                await Capture("journal");
                await Eval("pick('[data-v-journalclose]').click();monthPreview(11)");
                await Eval("""
                    pick('[data-v-latch]').click();
                    window.hinge=pick('[data-v-sheets]').getAnimations({subtree:true}).filter(a=>a.effect.target.matches('.uv-lid,.uv-spread'));
                    hinge.forEach(a=>{a.pause();a.currentTime=185});
                    """);
                await Wait("hinge.length===2 && worthAtFoot()");
                await Capture("binder-turn");
                await Eval("hinge.forEach(a=>a.finish())");
                await Wait("!pick('[data-v-bookface]').hidden && !pick('.uv-lid')");
                await Wait("pick('[data-v-bookface] .uv-emboss') && !pick('[data-v-bookface] progress, [data-v-index]')");
                await Wait("worthAtFoot() && !pick('.uv-leather-back')");
                await Capture("binder-closed");
                await Eval("""
                    prices.exaltedPerDivine=305;prices.chaosPerDivine=18.82073065840562;
                    state.poe2Cards.packs.push(
                      {at:6,uniqueBox:{seed:600,item:"Facebreaker",sale:{exaltedTicks:343109864721}}},
                      {at:7,uniqueBox:{seed:601,item:"currency-chaos",purchase:{type:"currency"},sale:{unit:"chaos",amount:1}}});
                    SSEVault.refresh(true);
                    window.receipts=JSON.stringify(state.poe2Cards.exchanges);
                    pick('[data-v-walletopen]').click();
                    pick('.wx-row[data-unit=exalted]').click();
                    pick('.wx-row[data-unit=chaos]').click();
                    """);
                await Wait("pick('.wx-count').textContent==='2 selected' && pick('.wx-target').title==='11.30263666 Div'");
                await Capture("exchange");
                await Eval("if(pick('.wx-submit').textContent==='Review exchange')pick('.wx-submit').click()");
                await Wait("pick('.wx-target.fixed') && JSON.stringify(state.poe2Cards.exchanges)===receipts");
                await Capture("review");
                await Wait("pick('.wx-target strong').textContent==='11.3 Div' && [...document.querySelectorAll('.wx-line b')].map(b=>b.textContent).join('|')==='3,431.09|1' && [...document.querySelectorAll('.wx-line b')].every(b=>getComputedStyle(b).whiteSpace==='nowrap' && b.scrollWidth<=b.clientWidth+1)");
                Console.WriteLine("PASS seasonal and ordinary binder, stash confirmation, journal fallback and exchange review.");
                await Eval("pick('[data-v-walletclose]').click()");
                await Eval("""
                    state.poe2Cards.slots={};
                    state.poe2Cards.packs=['standard','currency','currency',...Array(18).fill('booster')].map((type,i)=>
                      ({at:99,uniqueBox:{seed:i+1,locked:i===1,purchase:{type}}}));
                    SSEVault.refresh(true);
                    pick('[data-stack-open]').click();
                    """);
                await Wait("pick('[data-v-packpicker]').open && document.querySelectorAll('.uv-pack-choices article').length===3");
                await Eval("pick('.uv-pack-choices [data-pack=currency] button').click()");
                await Wait("!pick('[data-v-viewstack]').hidden && !pick('[data-v-stashtear]').disabled && pick('[data-v-packcontents]').textContent==='1 locked'");
                await Capture("stash-multiple");
                view.ZoomFactor=1.25;
                await Wait("innerWidth<1100 && pick('[data-v-stashtear]').getBoundingClientRect().bottom<=innerHeight");
                await Capture("stash-large-text");
                view.ZoomFactor=1;
                await Wait("innerWidth>1100");
                await Eval("pick('[data-v-viewstack]').click();pick('.uv-pack-choices [data-locked] button').click()");
                await Wait("pick('[data-v-stashtear]').disabled && pick('[data-v-stashhold]').textContent==='Unlock'");
                await Capture("stash-locked");
                await Eval("pick('[data-v-stashhold]').click()");
                await Wait("!pick('[data-v-stashtear]').disabled && pick('[data-stash-group=locked]').disabled");
                await Eval("pick('[data-v-stashhold]').click();pick('[data-v-stackback]').click();pick('[data-stash-group=locked]').click()");
                await Wait("pick('[data-v-stashtear]').disabled && pick('.uv-shelf-list').hidden");
                await Eval("pick('[data-stash-group=boxes]').click()");
                await Wait("pick('[data-v-packmodel] [data-carton]')");
                await Capture("stash-box");
                await Eval("pick('[data-v-packinspect]').click()");
                await Wait("!pick('[data-v-stashpeek]').hidden");
                await Eval("pick('[data-v-stashback]').click();pick('[data-stash-group=packs]').click()");
                await Wait("document.querySelectorAll('.uv-pack-choices article').length===2");
                await Eval("state.poe2Cards.packs=[];SSEVault.refresh(true)");
                await Wait("!pick('[data-stack-open]') && !pick('[data-v-packpicker]').open");
                Console.WriteLine("PASS single, mixed, individual, lock, unlock, filter, box inspect and empty pack stash.");
                // Buy through the shop and open from the real stash. Only this disposable
                // profile gets the mock sale and controlled finish roll.
                await Eval("""
                    state.poe2Cards.packs=[{at:1,uniqueBox:{seed:7,item:"Blackbraid",sale:{exalts:370}}}];
                    SSEVault.refresh(true);
                    pick('[data-v-shopopen]').click();
                    """);
                await Wait("pick('[data-v-shop]').open && !pick('[data-buy=cow]').disabled && pick('[data-pack=cow] .uv-table-print').naturalWidth===544");
                await Capture("cow-buy");
                await Eval("pick('[data-buy=cow]').click()");
                await Wait("!pick('[data-v-commitshop]').disabled && pick('[data-v-reviewshop]').textContent.includes('185')");
                await Capture("cow-checkout");
                await Eval("""
                    const randomCow=crypto.getRandomValues;
                    try {
                      // A 6% roll hits the new 8% threshold but missed at 5%.
                      const rolls=[Math.floor(.06*2**32),8947];
                      // Only the pack's own rolls. The hidden balance draws longer keys.
                      const real=randomCow.bind(crypto);
                      crypto.getRandomValues=a=>{if(a.length!==1)return real(a);a[0]=rolls.shift();return a};
                      pick('[data-v-commitshop]').click();
                    }finally{crypto.getRandomValues=randomCow}
                    """);
                await Wait("state.poe2Cards.packs[0].uniqueBox.purchase.type==='cow' && state.poe2Cards.packs[0].uniqueBox.purchase.cost===18500000000");
                await Wait("state.poe2Cards.packs[0].uniqueBox.purchase.vampireRoll===Math.floor(.06*2**32)");
                await Eval("pick('[data-v-shopclose]').click();pick('[data-stack-open]').click()");
                await Wait("pick('[data-v-packpicker]').open && !pick('[data-v-stashtear]').disabled && pick('[data-v-packmodel] .uv-foil-front .uv-table-print')?.naturalWidth===544");
                await Capture("cow-stash");
                await OpenFromStash("cow");
                await Wait("pick('[data-v-tear]') && !pick('[data-v-tear]').disabled");
                await Eval("pick('[data-v-tear]').click()");
                await Wait("readyArt('.uv-pull:not(.departing)')");
                await Wait("state.poe2Cards.packs[0].uniqueBox.finish==='vampire' && state.poe2Cards.packs[0].uniqueBox.extraCards.every(c=>!c.foil)");
                await Eval("window.nextCow=setInterval(()=>{if(pick('.uv-pull:not(.departing) [data-print=vampire]'))clearInterval(nextCow);else pick('[data-v-nextcard]')?.click()},120)");
                await Wait("readyArt('.uv-pull:not(.departing)') && pick('.uv-pull:not(.departing) .uv-card[data-print=vampire] .uv-number').textContent.startsWith('VF')");
                if(expectWebGL)await Wait("pick('.uv-pull:not(.departing) .uv-card.uv-printed')");
                await Task.Delay(600);
                await Capture("cow-final");
                await Eval("pick('[data-v-skipcards]').click()");
                await Wait("document.querySelectorAll('.uv-pack-pick').length===11 && pick('[data-pick=\"10\"] .uv-card[data-print=vampire]')");
                await Capture("cow-summary");
                await Eval("pick('.uv-pack-pick[data-print=vampire]').click()");
                await Wait("readyArt('[data-v-stage]') && pick('[data-v-stage] .uv-card[data-print=vampire]') && pick('[data-v-forge]').hidden");
                await Capture("cow-owned");
                await Eval("pick('[data-v-back]').click();pick('[data-v-done]').click()");
                await Wait("!pick('[data-v-main]').hidden");
                Console.WriteLine("PASS CoW checkout, sealed pack, guaranteed test hit on the final card only, summary and inspection.");
                await Eval("if(!pick('[data-v-bookface]').hidden)pick('[data-v-latch]').click()");
                await Wait("pick('[data-v-bookface]').hidden && !pick('.uv-lid')");
                // Exercise pointer capture and click-to-carry inside this WebView only.
                async Task OrbMouse(string selector,string type,int buttons) {
                    var p=JsonSerializer.Deserialize<double[]>(await Eval($"(r=>[r.x+r.width/2,r.y+r.height/2])(pick('{selector}').getBoundingClientRect())"))!;
                    await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",JsonSerializer.Serialize(new {
                        type,x=p[0],y=p[1],button="left",buttons,clickCount=type=="mouseMoved"?0:1
                    }));
                }
                await Eval("""
                    window.tryOrb=kind=>{
                      let seed=1;while(SSECardLogic.vaalOutcome(seed)!==kind)seed++;
                      state.poe2Cards.slots={0:"Ervigs_Cane/standard"};
                      state.poe2Cards.packs=[{at:1,uniqueBox:{seed:52,item:"Ervigs_Cane",finish:"standard"}}];
                      SSEVault.refresh(true);
                      pick('[data-pocket="0"]').click();
                      window.randomBeforeOrb=crypto.getRandomValues;
                      crypto.getRandomValues=a=>{a[0]=seed;return a};
                    };
                    tryOrb('foil');
                    """);
                await Wait("readyArt('[data-v-stage]') && !pick('[data-v-vaal]').disabled");
                await Task.Delay(320);
                await OrbMouse("[data-v-vaal]","mousePressed",1);
                await OrbMouse("[data-v-stage]","mouseMoved",1);
                await Wait("pick('.uv-orb-cursor') && !pick('[data-v-stage]').hasAttribute('data-turning')");
                await OrbMouse("[data-v-stage]","mouseReleased",0);
                await Wait("pick('[data-v-stage] .uv-vaal-seal') && !pick('.uv-orb-cursor') && !pick('[data-v-stage]').hasAttribute('data-turning')");
                await Eval("crypto.getRandomValues=randomBeforeOrb");
                await Capture("vaal-glow");
                await Wait("!pick('[data-v-stage]').dataset.forging && pick('[data-v-stage] .uv-vaal-seal').offsetWidth<=44");
                await Capture("ervig");
                await Eval("pick('[data-v-back]').click();tryOrb('brick')");
                await Wait("readyArt('[data-v-stage]') && !pick('[data-v-vaal]').disabled");
                await Eval("pick('[data-v-vaal]').click();pick('[data-v-stage]').click();crypto.getRandomValues=randomBeforeOrb");
                await Wait("state.poe2Cards.packs[0].uniqueBox.vaal && !pick('[data-v-stage]').hasAttribute('data-turning')");
                await Capture("vaal-mist");
                await Wait("!pick('[data-v-main]').hidden && !pick('[data-pocket=\"0\"] .uv-card')");
                Console.WriteLine("PASS Vaal pointer drag, foil hit and destroyed last copy without flipping.");
                await Eval("""
                    const standards=['Ezomyte_Peak','Bristleboar','Periphery'];
                    state.poe2Cards.slots={};
                    state.poe2Cards.packs=standards.map((item,i)=>{
                      state.poe2Cards.slots[i]=item+'/standard';
                      return {at:i+1,uniqueBox:{seed:52+i,item,finish:'standard',corrupted:i===0}};
                    });
                    SSEVault.refresh(true);
                    """);
                await Wait("readyArt('.uv-pocket[data-uv-id=Ezomyte_Peak]') && pick('.uv-pocket .uv-corruption')");
                await Capture("gems-rest");
                if (await Eval("matchMedia('(prefers-reduced-motion: no-preference)').matches")=="true")
                {
                    foreach (var id in new[]{"Ezomyte_Peak","Bristleboar","Periphery"})
                    {
                        var pocket=$".uv-pocket[data-uv-id={id}]";
                        await Wait($"readyArt('{pocket}')");
                        await OrbMouse(pocket,"mouseMoved",0);
                        await Wait($"pick('{pocket}').matches(':hover') && [1,3].every(i=>{{const gem=pick('{pocket} .uv-jewels b:nth-child('+i+') i');return gem.offsetWidth && +getComputedStyle(gem).opacity>.8}})");
                        await Capture("gems-"+id);
                    }
                    Console.WriteLine("PASS binder hover on both corner gems of Ezomyte Peak, Bristleboar and Periphery.");
                }
                await Eval("""
                    state.poe2Cards.slots={0:"Adonias_Ego/standard"};
                    state.poe2Cards.packs=[false,true].map((corrupted,i)=>({
                      at:i+1,uniqueBox:{seed:91+i,item:"Adonias_Ego",finish:"standard",corrupted}
                    }));
                    SSEVault.refresh(true);
                    """);
                await Wait("pick('[data-pocket=\"0\"] .uv-corruption')?.textContent==='Corrupted'");
                await Eval("inspectSlot(0)");
                await Wait("readyArt('[data-v-stage]') && pick('[data-v-stage] .uv-corruption')?.textContent==='Corrupted' && pick('[data-v-finish]').textContent==='Standard · Owned ×2 · Corrupted'");
                await Capture("mixed-corruption");
                Console.WriteLine("PASS mixed corruption label and separate ownership count.");
                await Eval("""
                    pick('[data-v-back]').click();
                    state.poe2Cards.slots={0:'Adonias_Ego/holo',2:'Periphery/standard'};
                    state.poe2Cards.packs=[
                      ['Adonias_Ego','holo'],['Adonias_Ego','vampire'],['Adonias_Ego','vampire'],
                      ['Periphery','standard'],['Periphery','vampire'],['Ezomyte_Peak','vampire']
                    ].map(([item,finish],i)=>({at:i+1,uniqueBox:{seed:101+i,item,finish,foil:finish!=='standard'}}));
                    SSEVault.refresh(true);
                    pick('[data-v-journal]').click();
                    pick('[data-journal-tab=sets]').click();
                    """);
                await Wait("['Wands','Bows','Helmets'].every(type=>pick('[data-journal-set='+type+'] progress')?.value===1)");
                await Eval("pick('[data-journal-tab=collection]').click()");
                await Wait("""
                    pick('.uv-j-overall progress')?.value===3 && pick('.uv-j-overall progress').max===561 &&
                    document.querySelectorAll('[data-journal-foil]').length===5 &&
                    [...document.querySelectorAll('[data-journal-foil] img')].every(i=>i.naturalWidth)
                    """);
                await Task.Delay(220);
                await Capture("journal-collection");
                foreach(var (finish,rank,owned,total) in new[]{
                    ("vampire",4,3,502),("holo",1,1,513),("corrupted",3,0,513),("gold",2,0,13),("mirror",0,0,2)})
                {
                    await Wait($"pick('[data-journal-foil={finish}] progress')?.value==={owned} && pick('[data-journal-foil={finish}] progress').max==={total}");
                    await Eval($"pick('[data-journal-foil={finish}]').click()");
                    await Wait($"pick('[data-v-stashgroup]').value==='{finish}' && pick('[data-v-stashcount]').textContent==='{total-owned} missing' && pick('.uv-missing-row')?.dataset.rank==='{rank}'");
                    if(finish=="vampire"){
                        await Wait("!pick('.uv-missing-row[data-uv-id=Adonias_Ego]') && [...document.querySelectorAll('.uv-missing-row img')].every(i=>i.naturalWidth)");
                        await Task.Delay(300);
                        await Capture("missing-vampires");
                        await Eval("pick('[data-v-next]').click()");
                        await Wait("pick('[data-v-range]').textContent.startsWith('9–')");
                        await Eval("pick('[data-v-search]').value='VF025';pick('[data-v-search]').dispatchEvent(new Event('input'))");
                        await Wait("pick('.uv-missing-row')?.dataset.uvId==='Atziris_Splendour' && document.querySelectorAll('.uv-missing-row').length===1");
                    }
                    await Eval("pick('.uv-missing-row').click()");
                    await Wait($"pick('[data-v-finish]').textContent.includes('Missing') && pick('[data-v-stage] .uv-card') && !pick('[data-v-inspect]').hidden");
                    await Eval("pick('[data-v-back]').click();pick('[data-v-journal]').click()");
                    await Wait("!pick('[data-v-journalpanel]').hidden && pick('[data-journal-foil]')");
                }
                await Eval("pick('[data-journal-browse]').click()");
                await Wait("!pick('[data-v-stash]').hidden && pick('[data-v-stashgroup]').value==='' && pick('[data-uv-filter=all]').getAttribute('aria-pressed')==='true'");
                await Eval("pick('[data-v-stashclose]').click();pick('[data-v-deck]').click()");
                await Wait("pick('[data-file=place] b').textContent==='3' && pick('[data-file=upgrade]').disabled");
                await Eval("pick('[data-file=place]').click()");
                await Wait("""
                    pick('[data-file=place]').disabled && pick('[data-file=upgrade]').disabled &&
                    state.poe2Cards.slots[0]==='Adonias_Ego/holo' && state.poe2Cards.slots[2]==='Periphery/standard' &&
                    Object.values(state.poe2Cards.slots).filter(k=>k.endsWith('/vampire')).length===3
                    """);
                await Eval("pick('[data-v-stashclose]').click()");
                await Wait("readyArt('[data-pocket=\"1\"]') && readyArt('[data-pocket=\"4\"]')");
                await Capture("vampire-pockets");
                await Eval("pick('[data-v-latch]').click()");
                await Wait("!pick('[data-v-bookface]').hidden && !pick('.uv-lid')");
                await Capture("vampire-cover");
                Console.WriteLine("PASS Vampire Foil auto-place, clean binder, Journal sets and five missing foil lists with inspection.");
                var orb = Path.Combine(cache, map["currency-divine"] + ".webp");
                if (args[2] != "fallback") File.Move(scream, Path.Combine(stage,"absent.webp"));
                File.WriteAllBytes(orb, new byte[new FileInfo(orb).Length]);
                if (await Eval("releaseErrors.length") != "0")
                    throw new InvalidDataException("Uncaught UI errors: " + await Eval("releaseErrors.slice(0,5)"));
                // Verify recovery in a second process without any in-memory artwork.
                File.WriteAllText(Path.Combine(stage,"expected-index.json"),manifest);
                var restart = new System.Diagnostics.ProcessStartInfo(Environment.ProcessPath!) {
                    UseShellExecute=false, CreateNoWindow=true, ArgumentList={exe,args[1],"repair",stage}
                };
                using var child = System.Diagnostics.Process.Start(restart)!;
                await child.WaitForExitAsync();
                if (child.ExitCode!=0) throw new InvalidDataException("Artwork repair process failed.");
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
