// Product catalogue. `src` is the card photo; `file` (inside public/products) is the
// face-free copy sent to the try-on service.
export const PRODUCTS = [
  { id: 'w1', gender: 'women', name: 'Cream Printed Wrap Dress', price: 69, src: '/products/dress1.png', file: 'dress1-garment.jpg', crop: [0.2, 0.25, 0.68, 0.7] },
  { id: 'w2', gender: 'women', name: 'Emerald Green Maxi Dress', price: 99, src: '/products/dress2.png', file: 'dress2-garment.jpg', crop: [0.02, 0.3, 0.96, 0.68] },
  { id: 'w3', gender: 'women', name: 'Green Brocade Anarkali', price: 85, src: '/products/dress3.png', file: 'dress3-garment.jpg', crop: [0.1, 0.2, 0.85, 0.72] },
  { id: 'm2', gender: 'men', name: 'Green Embroidered Kurta', price: 64, src: '/products/mens/green-embroidered-kurta.jpg', file: 'mens/green-embroidered-kurta-garment.jpg' },
  { id: 'm3', gender: 'men', name: 'Grey Compass Print Shirt', price: 55, src: '/products/mens/grey-compass-shirt.jpg', file: 'mens/grey-compass-shirt-garment.jpg' },
  { id: 'm4', gender: 'men', name: 'Green Checked Flannel Shirt', price: 62, src: '/products/mens/green-check-shirt.jpg', file: 'mens/green-check-shirt.jpg' },
];
