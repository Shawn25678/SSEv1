using System.Drawing;
using ExileLedger;

// Synthetic events only. No system hooks, game process or real config.
var menus = new GameMenuVisibility();
void Check(bool blocked, string step)
{
    if (menus.ChatBlocksLauncher != blocked) throw new Exception(step);
}
void Tap(uint key, uint mods = 0, bool focused = true)
{
    menus.Observe(key, true, mods, focused);
    menus.Observe(key, false, mods, focused);
}
Check(false, "ordinary gameplay");
foreach (uint mods in new uint[] { 0, 2, 4 })
{
    menus.Observe(13, true, mods, true);
    menus.Observe(13, true, mods, true);
    menus.Observe(13, false, mods, true);
    Check(true, "Enter, Ctrl+Enter, Shift+Enter and held-key repeat");
    Tap(32, 4);
    Tap(73);
    if (menus.Hidden) throw new Exception("Chat typing opened inventory");
    Tap(13, focused: false);
    menus.SetGame("poe2");
    Check(true, "focus and timer refresh");
    Tap(13);
    Check(false, "send");
    Tap(13, mods);
    Tap(27);
    Check(false, "cancel");
}
foreach (var bounds in new[] { new Rectangle(0, 0, 2560, 1440), new Rectangle(-1920, 40, 1920, 1080),
    new Rectangle(140, 80, 1280, 720), new Rectangle(0, 0, 3440, 1440) })
{
    Point Hud(int x, int y) => new(bounds.X + x * bounds.Height / 1440, bounds.Y + y * bounds.Height / 1440);
    Tap(13);
    foreach (var point in new[] { Hud(360, 1084), Hud(84, 1084), Hud(235, 553), Hud(720, 810),
        new Point(bounds.Left - 1, bounds.Top), new Point(bounds.Right, bounds.Bottom) })
    {
        if (menus.DismissChatOnClick(bounds, point)) throw new Exception("Non-dismissal click");
        Check(true, "inside chat or outside client");
    }
    if (menus.DismissChatOnClick(Rectangle.Empty, Point.Empty)) throw new Exception("No client");
    if (!menus.DismissChatOnClick(bounds, Hud(1280, 720))) throw new Exception("Click off chat");
    Check(false, "back in game");
    if (menus.DismissChatOnClick(bounds, Hud(1280, 720))) throw new Exception("Double dismissal");
    Tap(13);
    if (!menus.DismissChatOnClick(bounds, Hud(913, 553))) throw new Exception("Close button");
    Check(false, "close button");
}
menus.Configure(new[] { "user_input_mode=wasd", "[WASD_ACTION_KEYS]", "chat=84 0" });
Tap(84);
Tap(84);
Tap(32, 4);
Check(true, "typing a rebound chat key");
Tap(13);
Check(false, "Enter after remapping");
Tap(84);
menus.SetGame("poe1");
Check(false, "switch to PoE 1");
menus.Configure(Array.Empty<string>());
Tap(13);
Tap(32, 4);
Check(false, "PoE 1 launcher unchanged");
if (menus.DismissChatOnClick(new Rectangle(0, 0, 2560, 1440), new Point(1280, 720)))
    throw new Exception("PoE 1 click changed chat");
Tap(73);
if (menus.Hidden) throw new Exception("PoE 1 menu tracking changed");
menus.SetGame("poe2");
Check(false, "no stale chat state");
Console.WriteLine("PASS PoE 2 chat, click dismissal, custom bindings, held keys and PoE 1 isolation.");

// Ctrl+Alt+D is its own shortcut: Ctrl+D and Alt+D go through to the game.
var keys = new MovementShortcutState();
var price = new[] { (id: 3, modifiers: 0x4000u | 3u, key: 0x44u) };
foreach (var (mods, expected) in new[] { (0u, 0), (1u, 0), (2u, 0), (3u, 3), (7u, 0) })
{
    var hit = keys.Handle(0x44, true, true, mods, price);
    if (hit.Action != expected || hit.Block != (expected != 0)) throw new Exception("Ctrl+Alt+D with modifiers " + mods);
    if (keys.Handle(0x44, true, true, mods, price).Action != 0 && expected != 0) throw new Exception("held key repeats");
    keys.Handle(0x44, false, true, mods, price);
}
if (keys.Handle(0x44, true, false, 3, price).Block) throw new Exception("outside the game");
Console.WriteLine("PASS Ctrl+Alt price shortcut.");
