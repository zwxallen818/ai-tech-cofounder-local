import { _electron as electron } from "playwright";

async function main() {
  const app = await electron.launch({ args: ["."] });
  const window = await app.firstWindow();

  await window.waitForSelector("#project-name");
  await window.fill("#project-name", "E2E Project");
  await window.fill("#project-folder", process.cwd());
  await window.click("#add-project");
  await window.waitForSelector("[data-open]");
  await window.click("[data-open]");

  await window.waitForSelector("#chat-message");
  await window.fill("#chat-message", "请帮我规划一个任务");
  await window.click("#send-message");
  await window.waitForTimeout(800);
  await window.click("[data-tab=\"kanban\"]");
  await window.fill("#task-title", "E2E generated task");
  await window.click("#add-task");
  await window.waitForSelector(".kanban-task");

  await window.click("[data-tab=\"diff\"]");
  await window.click("#refresh-diff");
  await window.waitForTimeout(300);

  await app.close();
  console.log("E2E smoke passed");
}

main().catch((error) => {
  console.error("E2E failed", error);
  process.exit(1);
});
