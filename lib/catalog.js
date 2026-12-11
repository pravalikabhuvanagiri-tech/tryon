// Garments are inline SVGs so the demo has no external image dependencies.
// Replace `svg` with real transparent PNG URLs (`src`) for production products.
const dress = (c1, c2) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><path d="M70 10 L85 10 Q100 40 115 10 L130 10 L140 110 L190 310 Q100 325 10 310 L60 110 Z" fill="url(#g)"/><path d="M60 110 L140 110" stroke="rgba(0,0,0,.25)" stroke-width="4"/></svg>`;
const shirt = (kind) => {
  const print = kind === 'tribal';
  const fill = print ? 'url(#bands)' : '#d98f88';
  const pattern = print
    ? `<pattern id="motif" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M17 2 31 17 17 32 3 17Z" fill="none" stroke="#f6bf44" stroke-width="3"/><path d="M17 9 25 17 17 25 9 17Z" fill="#d82759" stroke="#fff2cf" stroke-width="2"/><circle cx="17" cy="17" r="2" fill="#16234c"/></pattern><pattern id="bands" width="200" height="96" patternUnits="userSpaceOnUse"><rect width="200" height="96" fill="#f3e8cd"/><path d="M0 5h200v20H0zM0 68h200v24H0z" fill="#1e254b"/><path d="M0 35h200v27H0z" fill="#c74349"/><path d="M0 5h200v20H0zM0 68h200v24H0z" fill="url(#motif)"/><path d="m8 49 12-12 12 12-12 12zm40 0 12-12 12 12-12 12zm40 0 12-12 12 12-12 12zm40 0 12-12 12 12-12 12zm40 0 12-12 12 12-12 12z" fill="#f4ca53" stroke="#20254a" stroke-width="3"/></pattern>`
    : `<pattern id="motif" width="42" height="42" patternUnits="userSpaceOnUse"><path d="M21 3 39 21 21 39 3 21Z" fill="none" stroke="#26304d" stroke-width="2.5"/><path d="M21 12 30 21 21 30 12 21Z" fill="none" stroke="#26304d" stroke-width="2"/><path d="M21 16v10M16 21h10" stroke="#26304d" stroke-width="2"/></pattern>`;
  const trim = print
    ? `<path d="M90 10Q130 36 170 10L151 67 130 47 109 67Z" fill="#f4e7cf" stroke="#27264a" stroke-width="3"/><path d="M130 49v243" stroke="#f6d269" stroke-width="3"/>`
    : `<path d="M90 10Q130 36 170 10L150 55l-20-16-20 16Z" fill="#d98f88" stroke="#26304d" stroke-width="2"/><path d="M130 56v226" stroke="#f1c4bb" stroke-width="2"/>`;
  const neck = print ? 'M90 10Q130 36 170 10L150 55 130 40 110 55Z' : 'M90 10Q130 36 170 10L150 48 130 38 110 48Z';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 300"><defs>${pattern}<clipPath id="body"><path d="${neck}L240 40 255 110 212 120 212 295 48 295 48 120 5 110 20 40Z"/></clipPath></defs><g clip-path="url(#body)"><path d="M0 0h260v300H0z" fill="${fill}"/>${!print ? '<path d="M0 0h260v300H0z" fill="url(#motif)"/>' : ''}<path d="M0 0h260v300H0z" fill="transparent"/></g><path d="${neck}" fill="${print ? '#f3e8cd' : '#d98f88'}" stroke="#26304d" stroke-width="2"/>${trim}${print ? '' : '<g fill="#735c50"><circle cx="130" cy="76" r="3"/><circle cx="130" cy="98" r="3"/><circle cx="130" cy="120" r="3"/><circle cx="130" cy="142" r="3"/><circle cx="130" cy="164" r="3"/></g>'}<path d="M20 40 5 110l43 10M240 40l15 70-43 10" fill="none" stroke="#26304d" stroke-width="2"/></svg>`;
};
const uri = (s) => 'data:image/svg+xml;utf8,' + encodeURIComponent(s);

export const PRODUCTS = [
  // crop = [x, y, w, h] as fractions of the photo: the dress area used for the live overlay
  { id: 'w1', gender: 'women', name: 'Cream Printed Wrap Dress', price: 69, src: '/products/dress1.png', file: 'dress1-garment.jpg', crop: [0.2, 0.25, 0.68, 0.7] },
  { id: 'w2', gender: 'women', name: 'Emerald Green Maxi Dress', price: 99, src: '/products/dress2.png', file: 'dress2-garment.jpg', crop: [0.02, 0.3, 0.96, 0.68] },
  { id: 'w3', gender: 'women', name: 'Green Brocade Anarkali', price: 85, src: '/products/dress3.png', file: 'dress3-garment.jpg', crop: [0.1, 0.2, 0.85, 0.72] },
  { id: 'm1', gender: 'men', name: 'Geometric Print Shirt', price: 58, src: '/products/mens/geometric-print-shirt.png' },
  { id: 'm2', gender: 'men', name: 'Embroidered Pink Kurta Shirt', price: 64, src: uri(shirt('embroidered')) },
];
