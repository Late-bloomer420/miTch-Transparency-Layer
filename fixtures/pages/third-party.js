// Synthetic "third-party" script for user tests. Sends nothing anywhere.
(function () {
  try {
    var c = document.createElement("canvas");
    var ctx = c.getContext("2d");
    ctx.fillText("probe", 2, 10);
    c.toDataURL();
    localStorage.setItem("tp_visitor", "synthetic");
  } catch (e) {}
})();
