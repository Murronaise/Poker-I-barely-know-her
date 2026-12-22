const T = window.__fxTools, q = (s, r = document) => [...r.querySelectorAll(s)], byText = (re) => q("*").filter((e) => re.test(e.textContent.trim())).pop();
const cardOf = (e, min = innerWidth * 0.8) => { while (e && !(e.offsetWidth > min && parseFloat(getComputedStyle(e).borderTopWidth) > 0)) e = e.parentElement; return e; };
T.capOn(cardOf(byText(/^last weekend of december$/i)));
