const CATEGORY_FALLBACK_IMAGES: Record<string, string> = {
  "ดาราศาสตร์": "/images/events/observatory.jpg",
  "วัฒนธรรม": "/images/events/monks.jpg",
  "เทศกาล": "/images/events/silk-fest.webp",
  "กีฬา": "/images/events/marathon.jpg",
  "งานวิ่ง": "/images/events/marathon.jpg",
  "คอนเสิร์ต": "/images/events/concert.jpg",
  "งานแสดงสินค้า": "/images/events/expo.jpg",
  "งานสัมมนา": "/images/events/seminar.jpg",
};

export function getFallbackPoster(category: string): string {
  return CATEGORY_FALLBACK_IMAGES[category] || "/images/events/observatory.jpg";
}
