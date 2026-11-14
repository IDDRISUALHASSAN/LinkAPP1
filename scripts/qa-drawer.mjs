export default async function run(page) {
  await page.route("**/linkapp2.onrender.com/**", async (route) => {
    const url = route.request().url();
    let body = { success: true, data: [] };
    if (url.includes("/login")) {
      body = { success: true, token: "fake-token", userId: "68d7bc30cfcb630a0ddfba4e", user: { _id: "68d7bc30cfcb630a0ddfba4e", name: "QA" } };
    } else if (url.includes("unread-count")) body = { success: true, count: 0 };
    else if (url.includes("/me/settings")) body = { success: true, settings: { name: "QA", isPrivate: false, commentPermission: "everyone", messagePermission: "everyone", inquiryPermission: "everyone", notificationPrefs: {} } };
    else if (url.includes("/me/blocked")) body = { success: true, users: [] };
    else if (url.includes("notifications")) body = { success: true, notifications: [], unreadCount: 0 };
    else if (url.includes("videos") || url.includes("feed")) body = { success: true, videos: [], nextCursor: null, hasNextPage: false };
    else if (url.includes("inquiries")) body = { success: true, threads: [], items: [], unreadCount: 0 };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  await page.goto("http://localhost:8092/home", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(15000);
  const results = { steps: [] };
  for (const item of ["Settings", "Notifications", "Contacts", "Profile", "Inquiries", "Logout"]) {
    try {
      // use JS click on the text node — RN-web tap handlers sit on parents
      await page.evaluate((label) => {
        const els = Array.from(document.querySelectorAll("div"));
        const el = els.find((e) => e.textContent === label && e.children.length === 0);
        if (!el) throw new Error("not found " + label);
        el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      }, item);
      await page.waitForTimeout(6000);
      const info = await page.evaluate(() => ({ url: location.href, body: document.body.innerText.slice(0, 250) }));
      results.steps.push({ clicked: item, ...info });
    } catch (e) {
      results.steps.push({ clicked: item, error: String(e).slice(0, 150) });
    }
  }
  return results;
}
