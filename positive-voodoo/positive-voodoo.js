/*
  Positive Voodoo — Wix custom element
  In Wix: Add > Embed Code > Custom Element, then "Choose Source":
    Server URL: https://heylacey.github.io/positive-voodoo/positive-voodoo.js
    Tag name:   positive-voodoo
  Stretch the element to the size you want; the experience fills it.
  Optional: add an attribute doll="beetle-baron" to open on a specific doll.
*/
(function () {
  var PAGE = 'https://heylacey.github.io/positive-voodoo/walk/';

  class PositiveVoodoo extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      var root = this.attachShadow({ mode: 'open' });
      var src = this.getAttribute('src') || PAGE;
      var doll = this.getAttribute('doll');
      if (doll) src += '#' + encodeURIComponent(doll);
      root.innerHTML =
        '<style>' +
          ':host{display:block;width:100%;height:100%;min-height:520px;background:#0d0c0b;overflow:hidden}' +
          'iframe{display:block;width:100%;height:100%;border:0}' +
        '</style>' +
        '<iframe src="' + src + '" title="Positive Voodoo" ' +
          'allow="autoplay; fullscreen" allowfullscreen loading="eager"></iframe>';
    }
  }

  if (!customElements.get('positive-voodoo')) {
    customElements.define('positive-voodoo', PositiveVoodoo);
  }
})();
