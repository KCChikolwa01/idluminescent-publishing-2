(function () {
  var hero = document.querySelector("main.feed > section.feature");
  var more = document.getElementById("more-books");
  if (!hero || !more) return;

  var stamp = document.createElement("script");
  stamp.src = "/home-books.js";
  stamp.defer = true;
  document.body.appendChild(stamp);
})();
