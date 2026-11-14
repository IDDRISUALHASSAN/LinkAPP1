export default async function run(page, ui) {
  await page.route("**/linkapp2.onrender.com/**", async (route) => {
    const url = route.request().url();
    let body = { success: true, data: [] };
    if (url.includes("/login")) {
      body = { success: true, token: "fake-token", userId: "68d7bc30cfcb630a0ddfba4e", user: { _id: "68d7bc30cfcb630a0ddfba4e", name: "QA" } };
    } else if (url.includes("unread-count")) {
      body = { success: true, count: 0 };
    } else if (url.includes("/me/settings")) {
      body = { success: true, settings: { name: "QA", isPrivate: false, commentPermission: "everyone", messagePermission: "everyone", inquiryPermission: "everyone", notificationPrefs: {} } };
    } else if (url.includes("/me/blocked")) {
      body = { success: true, users: [] };
    } else if (url.includes("notifications")) {
      body = { success: true, notifications: [], unreadCount: 0 };
    } else if (url.includes("videos") || url.includes("feed")) {
      body = { success: true, videos: [], nextCursor: null, hasNextPage: false };
    } else if (url.includes("inquiries")) {
      body = { success: true, threads: [], items: [], unreadCount: 0 };
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  await page.goto("http://localhost:8092", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[placeholder*="phone number" i]', { timeout: 60000 });
  await page.locator('input[placeholder*="phone number" i]').fill("233550000000");
  await page.locator('input[type="password"]').fill("test1234");
  await page.getByText("Sign In", { exact: true }).click();
  await page.waitForTimeout(20000);
  const info = await page.evaluate(() => ({
    url: location.href,
    body: document.body.innerText.slice(0, 800),
  }));
  return info;
}
