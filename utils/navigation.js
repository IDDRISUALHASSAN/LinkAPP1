export function goBackOrFallback(router, fallbackHref = "/") {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallbackHref);
  }
}
