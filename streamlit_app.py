import base64
import json
from pathlib import Path
import streamlit as st
import streamlit.components.v1 as components

st.set_page_config(
    page_title="Smart Canteen Ordering & Billing System | GCET",
    page_icon="☕",
    layout="wide",
    initial_sidebar_state="collapsed",
)

# Remove default Streamlit outer padding so the embedded web app fills the screen cleanly
st.markdown(
    """
    <style>
      .block-container {
        padding-top: 0.5rem !important;
        padding-bottom: 0 !important;
        padding-left: 0.5rem !important;
        padding-right: 0.5rem !important;
        max-width: 100% !important;
      }
      header[data-testid="stHeader"] {
        height: 2.2rem;
      }
      iframe {
        border: none !important;
      }
    </style>
    """,
    unsafe_allow_html=True,
)

BASE_DIR = Path(__file__).parent


def image_to_data_uri(relative_path: str) -> str:
    img_path = BASE_DIR / relative_path
    if not img_path.exists():
        return relative_path
    encoded = base64.b64encode(img_path.read_bytes()).decode("ascii")
    return f"data:image/jpeg;base64,{encoded}"


html_text = (BASE_DIR / "index.html").read_text(encoding="utf-8")
css_text = (BASE_DIR / "style.css").read_text(encoding="utf-8")
js_text = (BASE_DIR / "app.js").read_text(encoding="utf-8")
menu_data = json.loads((BASE_DIR / "menu.json").read_text(encoding="utf-8"))

# Embed images as base64 data URIs so they render inside Streamlit's iframe
for item in menu_data:
    rel_img = item.get("image", "")
    if rel_img:
        data_uri = image_to_data_uri(rel_img)
        item["image"] = data_uri
        js_text = js_text.replace(f'"{rel_img}"', f'"{data_uri}"')

# Shim fetch("menu.json") inside the srcdoc iframe so menu.json loads cleanly
menu_json_str = json.dumps(menu_data)
fetch_shim = f"""
<script>
  (function () {{
    const originalFetch = window.fetch ? window.fetch.bind(window) : null;
    const embeddedMenu = {menu_json_str};
    window.fetch = function (resource, init) {{
      if (typeof resource === "string" && resource.replace(/^\\.\\//, "") === "menu.json") {{
        return Promise.resolve(
          new Response(JSON.stringify(embeddedMenu), {{
            status: 200,
            headers: {{ "Content-Type": "application/json" }}
          }})
        );
      }}
      return originalFetch ? originalFetch(resource, init) : Promise.reject(new Error("Fetch unavailable"));
    }};
  }})();
</script>
"""

html_text = html_text.replace(
    '<link rel="stylesheet" href="style.css" />',
    f"<style>\n{css_text}\n</style>",
)
html_text = html_text.replace(
    '<script src="app.js"></script>',
    f"{fetch_shim}\n<script>\n{js_text}\n</script>",
)

components.html(html_text, height=2200, scrolling=True)
