# Icon sources

Each PNG in `assets/images` is a 1024x1024 headless Chrome screenshot of these pages,
which reuse the bougainvillea symbols from `reference/index.html`:

```sh
chrome --headless=new --hide-scrollbars --default-background-color=00000000 \
  --window-size=1024,1024 --screenshot=icon.png file:///.../assets/source/icon.html
```

icon.html -> icon.png, fg.html -> android-icon-foreground.png, bg.html ->
android-icon-background.png, mono.html -> android-icon-monochrome.png,
splash.html -> splash-icon.png.
