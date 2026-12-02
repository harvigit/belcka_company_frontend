import { useEffect } from "react";

// The browser tab title of a survey page. In the built app the default title ("Belcka", from the root layout) can be
// written after the page's own <title>, so the tab showed "Belcka" on the survey page. Set it here, and put it back
// if something replaces it while the page is open.
export function usePageTitle(title: string) {
  useEffect(() => {
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [title]);
}
