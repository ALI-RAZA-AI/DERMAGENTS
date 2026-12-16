"""End-to-end browser test of the Derm Agents single-page site (Playwright).

usage: python frontend/tests/e2e.py [http://127.0.0.1:8000]
Checks every section renders, the agent workflow and all reasoning tabs work, the clinic
simulation starts, the knowledge base answers, no horizontal overflow and no console errors,
in light and dark themes, on desktop and mobile widths. Screenshots go to tests/screenshots/.
"""
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"
OUT = Path(__file__).parent / "screenshots"
OUT.mkdir(exist_ok=True)
SECTIONS = ["scan", "evidence", "agents", "patients", "pipeline", "clinic", "knowledge", "records"]
TABS = ["Chain of thought", "Self-consistency", "Tree of thought", "Examples", "ReAct", "NFA", "Feedback"]
IGNORE = ("GL Driver Message", "GPU stall", "WebGL", "software WebGL")


def run(p, width, theme, errors, deep):
    b = p.chromium.launch()
    page = b.new_page(viewport={"width": width, "height": 900})
    if theme == "dark":
        page.add_init_script("try{localStorage.setItem('derm.theme','dark')}catch(e){}")
    tag = f"{width}_{theme}"
    page.on("console", lambda m: errors.append(f"[{tag}] {m.type}: {m.text}") if m.type in ("error", "warning") and not any(s in m.text for s in IGNORE) else None)
    page.on("pageerror", lambda e: errors.append(f"[{tag}] pageerror: {e}"))
    page.on("response", lambda r: errors.append(f"[{tag}] HTTP {r.status} {r.url}") if "/api/" in r.url and r.status >= 400 else None)
    page.goto(BASE + "/"); page.wait_for_load_state("networkidle"); time.sleep(1)
    for s in SECTIONS:
        if page.locator(f"section#{s}").count() != 1:
            errors.append(f"[{tag}] section #{s} missing")

    # scan -> agents -> every reasoning tab
    page.locator("#scan button[title^='Acne']").first.click()
    page.locator("#scan").get_by_role("button", name="Blackheads or whiteheads").click()
    page.locator("#scan").get_by_role("radio", name="Multi-shot").click()
    page.locator("#scan").get_by_role("button", name="Run the agents").click()
    page.locator("#evidence").get_by_role("tab", name="Chain of thought").wait_for(timeout=60000)
    for t in TABS:
        page.locator("#evidence").get_by_role("tab", name=t).click()
        time.sleep(0.2)
        if not page.locator("#evidence [role=tabpanel]").inner_text().strip():
            errors.append(f"[{tag}] reasoning tab '{t}' is empty")
    page.locator("#evidence").get_by_role("tab", name="Examples").click()
    if page.locator("#evidence figure img").count() < 3:
        errors.append(f"[{tag}] multi-shot examples not shown")

    # agents: messages drawn in the log and the sequence diagram
    if page.locator("#agents ol li").count() < 5:
        errors.append(f"[{tag}] agent message log empty")
    if page.locator("#agents svg[aria-label^='Sequence'] line").count() < 5:
        errors.append(f"[{tag}] sequence diagram empty")
    for v in ["Workflow", "Matrix", "Roles"]:
        page.locator("#agents").get_by_role("tab", name=v).click(); time.sleep(0.2)

    if deep:
        # patient registration -> roster -> scan that patient
        page.locator("#patients input[placeholder='Synthetic patient']").fill("E2E patient")
        page.locator("#patients").get_by_role("button", name="Itching").click()
        page.locator("#patients").get_by_role("button", name="Register").click()
        page.locator("#patients").get_by_text("E2E patient").first.wait_for(timeout=15000)
        page.locator("#patients tr", has_text="E2E patient").first.get_by_role("button", name="Scan").click()
        page.locator("#scan").get_by_text("E2E patient").first.wait_for(timeout=10000)

        # clinic simulation
        page.locator("#clinic").scroll_into_view_if_needed()
        page.locator("#clinic").get_by_role("button", name="Reset").click()
        time.sleep(0.5)
        page.locator("#clinic").get_by_role("button", name="Start").click()
        page.locator("#clinic").get_by_text("Doctor queue").first.wait_for(timeout=30000)
        time.sleep(2)
        page.locator("#clinic").get_by_role("button", name="Pause").click()
        # knowledge base
        page.locator("#knowledge").get_by_role("button", name="How is eczema treatment stepped up?").click()
        page.locator("#knowledge").get_by_text("Sources", exact=True).wait_for(timeout=30000)

    ov = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
    if ov:
        errors.append(f"[{tag}] horizontal overflow")
    page.evaluate("document.querySelectorAll('.reveal').forEach(e => e.classList.add('is-in'))")
    page.screenshot(path=str(OUT / f"site_{tag}.png"), full_page=True)
    b.close()


def main():
    errors: list[str] = []
    with sync_playwright() as p:
        run(p, 1440, "light", errors, deep=True)
        run(p, 1440, "dark", errors, deep=False)
        run(p, 390, "light", errors, deep=False)
    print(json.dumps({"errors": errors}, indent=1))
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
