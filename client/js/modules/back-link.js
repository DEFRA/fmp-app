export function initBackLinks () {
  document.addEventListener('DOMContentLoaded', function () {
    const backLinks = document.querySelectorAll('[data-back-link], [data-back-england]')
    backLinks.forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault()
        window.history.back()
      })
    })
  })
}
