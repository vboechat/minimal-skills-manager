const app = document.querySelector<HTMLElement>("#app");

if (app) {
  const heading = document.createElement("h1");
  heading.className = "text-2xl font-semibold";
  heading.textContent = "Minimal Skills Manager";
  app.replaceChildren(heading);
}
