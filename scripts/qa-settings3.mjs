export default async function run(page) {
  let lastBody = {};
  await page.route("**/linkapp2.onrender.com/**", async (route) => {
    const url = route.request().url();
    const req = route.request();
    let body = { success: true, data: [] };
    if (url.includes("unread-count")) body = { success: true, count: 0 };
    else if (url.includes("/me/settings")) {
      if (req.method() === "PATCH") {
        const postData = req.postData() || "{}";
        const parsed = JSON.parse(postData);
        lastBody.patch = parsed;
        body = {
          success: true,
          settings: { name: "QA", ...parsed, notificationPrefs: {} },
        };
      } else {
        body = {
          success: true,
          settings: {
            name: "QA",
            isPrivate: false,
            commentPermission: lastBody.commentPermission || "everyone",
            messagePermission: "everyone",
            inquiryPermission: "everyone",
            notificationPrefs: {},
          },
        };
      }
    } else if (url.includes("/me/blocked")) body = { success: true, users: [] };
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
  // open Who can comment modal
  await page.evaluate(() => {
    const el = Array.from(document.querySelectorAll("div")).find(
      (e) => e.textContent === "Who can comment" && e.children.length === 0,
    );
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await page.waitForTimeout(2500);
  // click Followers option
  await page.evaluate(() => {
    const el = Array.from(document.querySelectorAll("div")).find(
      (e) => e.textContent === "Followers" && e.children.length === 0,
    );
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await page.waitForTimeout(4000);
  const rowValue = await page.evaluate(() => {
    const t = document.body.innerText;
    const i = t.indexOf("Who can comment");
    return t.slice(i, i + 60);
  });
  return { patchSent: lastBody.patch, rowValue };
}
