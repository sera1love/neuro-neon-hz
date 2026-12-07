window.LUG_BUILD = "r12";
console.info("[lug] build " + window.LUG_BUILD);
(function () {
  const set = () => {
    const s = document.getElementById("buildStamp");
    if (s) s.textContent = "сборка " + window.LUG_BUILD;
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", set);
  else set();
})();
