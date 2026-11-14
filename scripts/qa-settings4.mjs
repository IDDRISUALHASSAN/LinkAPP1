export default async function run(page) {
  let lastBody = {};
  await page.route("**/linkapp2.onrender.com/**", async (route) => {
    const url = route.request().url();
    const req = route.request();
    let body = { success: true, data: [] };
    if (url.includes("unread-count")) body = { success: true, count: 0 };
    else if (url.includes("/me/settings")) {
      if (req.method() === "PATCH") {
        const parsed = JSON.parse(req.postData() || "{}");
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
            commentPermission: lastBody.patch?.commentPermission || "everyone",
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
  // toggle Private account switch: find the row containing the text and click the switch inside
  await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll("div"));
    const label = rows.find(
      (e) => e.textContent === "Private account" && e.children.length === 0,
    );
    // walk up to the touchable row and click it
    let row = label;
    for (let i = 0; i < 6 && row.parentElement; i++) row = row.parentElement;
    row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await page.waitForTimeout(4000);
  const result = {
    patchSent: lastBody.patch,
    body: await page.evaluate(() => document.body.innerText.slice(0, 500)),
  };
  return result;
}
