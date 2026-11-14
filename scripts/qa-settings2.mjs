export default async function run(page) {
  await page.route("**/linkapp2.onrender.com/**", async (route) => {
    const url = route.request().url();
    let body = { success: true, data: [] };
    if (url.includes("unread-count")) body = { success: true, count: 0 };
    else if (url.includes("/me/settings"))
      body = {
        success: true,
        settings: {
          name: "QA",
          isPrivate: false,
          commentPermission: "everyone",
          messagePermission: "everyone",
          inquiryPermission: "everyone",
          notificationPrefs: {},
        },
      };
    else if (url.includes("/me/blocked")) body = { success: true, users: [] };
    else if (url.includes("notifications"))
      body = { success: true, notifications: [], unreadCount: 0 };
    else if (url.includes("videos") || url.includes("feed"))
      body = {
        success: true,
        videos: [],
        nextCursor: null,
        hasNextPage: false,
      };
    else if (url.includes("inquiries"))
      body = { success: true, threads: [], items: [], unreadCount: 0 };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
  await page.goto("http://localhost:8092/setting", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForTimeout(15000);
  const results = {};
  // click "Who can comment" text
  await page.evaluate(() => {
    const el = Array.from(document.querySelectorAll("div")).find(
      (e) => e.textContent === "Who can comment" && e.children.length === 0,
    );
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await page.waitForTimeout(3000);
  results.modalOpen = await page.evaluate(() =>
    document.body.innerText.slice(0, 700),
  );
  return results;
}
