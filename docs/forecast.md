# Forecast: the day of the hundred

Source: `src/domain/forecast.ts`.

Progress in strength gets slower over time, so the maximum is fitted as

`max = a + b * sqrt(days since first test)`

The slope `b` is the **Theil-Sen estimator**: the median of the slopes between all pairs of points. One bad test day
barely moves it. The band uses the 25 % and 75 % quantiles of those slopes, anchored at today's fitted value.

A forecast is only shown with at least 4 points over at least 28 days. It says "no trend" when the slope is flat and
"too far" beyond 5 years. It is an estimate, not a promise.
