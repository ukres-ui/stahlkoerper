# 0002: Preact, signals and own SVG charts

Status: accepted

Preact keeps the main bundle small. Charts are drawn as SVG in `ui/charts` instead of adding a chart library: the app
needs few chart types, they must match both themes and should animate.
