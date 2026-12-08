# 0003: MediaPipe pose detection, pinned to 0.10.34

Status: accepted

MediaPipe Pose Landmarker gives 33 joint points in the browser. Newer releases of `@mediapipe/tasks-vision` send usage
statistics to Google, which contradicts the promise that nothing leaves the device. The version is therefore pinned
exactly to 0.10.34, and the Content-Security-Policy blocks other connections as a second line of defence.

Before raising the version: read the release notes and watch the network requests of the counter page.
