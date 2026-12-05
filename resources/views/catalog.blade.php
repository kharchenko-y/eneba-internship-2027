<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    @php($description = $preview['description'] ?? 'Browse indie games and compare demo seller offers by platform, activation region and price.')
    <meta name="description" content="{{ $description }}">
    @isset($preview)
        <link rel="canonical" href="{{ $preview['url'] }}">
        <meta property="og:type" content="website">
        <meta property="og:url" content="{{ $preview['url'] }}">
        <meta property="og:title" content="{{ $pageTitle }} – Night Arcade">
        <meta property="og:description" content="{{ $description }}">
        @if($preview['image'] !== null)
            <meta property="og:image" content="{{ $preview['image'] }}">
        @endif
    @endisset
    <meta name="theme-color" content="#2e1261">
    <link rel="icon" href="/favicon.ico" sizes="any">
    <title>{{ $pageTitle }} – Night Arcade</title>
    @viteReactRefresh
    @vite('resources/js/main.tsx')
</head>
<body>
    <div id="catalog-root"></div>
    <noscript>Enable JavaScript to browse Night Arcade.</noscript>
</body>
</html>
