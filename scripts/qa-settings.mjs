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
    else if (url.includes("/users/"))
      body = {
        success: true,
        user: { _id: "x", name: "QA", followersCount: 0, followingCount: 0 },
        following: false,
      };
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
  const results = { steps: [] };
  // Private account switch — find the text and click it (switch row)
  try {
    await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll("div"));
      const el = els.find(
        (e) => e.textContent === "Private account" && e.children.length === 0,
      );
      el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await page.waitForTimeout(4000);
    const body = await page.evaluate(() =>
      document.body.innerText.slice(0, 400),
    );
    results.steps.push({ clicked: "Private account", body });
  } catch (e) {
    results.steps.push({
      clicked: "Private account",
      error: String(e).slice(0, 150),
    });
  }
  // Who can comment row -> opens modal; then select "Followers"
  try {
    await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll("div"));
      const el = els.find(
        (e) => e.textContent === "Who can comment" && e.children.length === 0,
      );
      el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await page.waitForTimeout(3000);
    const before = await page.evaluate(() =>
      document.body.innerText.slice(0, 500),
    );
    // click "Followers" option in the modal
    await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll("div"));
      const el = els.find(
        (e) => e.textContent === "Followers" && e.children.length === 0,
      );
      if (el) el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await page.waitForTimeout(3000);
    const after = await page.evaluate(() =>
      document.body.innerText.slice(0, 500),
    );
    results.steps.push({ clicked: "Who can comment", before, after });
  } catch (e) {
    results.steps.push({
      clicked: "Who can comment",
      error: String(e).slice(0, 150),
    });
  }
  // Blocked users
  try {
    await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll("div"));
      const el = els.find(
        (e) => e.textContent === "Blocked users" && e.children.length === 0,
      );
      el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await page.waitForTimeout(3000);
    const body = await page.evaluate(() =>
      document.body.innerText.slice(0, 400),
    );
    results.steps.push({ clicked: "Blocked users", body });
  } catch (e) {
    results.steps.push({
      clicked: "Blocked users",
      error: String(e).slice(0, 150),
    });
  }
  return results;
}
