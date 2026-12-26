export type Platform = 'Facebook' | 'Instagram' | 'TikTok';
export type Service = { id: number; platform: Platform; name: string; rate: number; min: number; max: number; description: string };
export const services: Service[] = [
  { id: 101, platform: 'Facebook', name: 'Page Followers', rate: 42, min: 100, max: 100000, description: 'Worldwide · Sample service' },
  { id: 102, platform: 'Facebook', name: 'Post Reactions', rate: 28, min: 100, max: 100000, description: 'Mixed reactions · Sample service' },
  { id: 103, platform: 'Facebook', name: 'Post Views', rate: 15, min: 500, max: 500000, description: 'Video and reel views · Sample service' },
  { id: 201, platform: 'Instagram', name: 'Profile Followers', rate: 55, min: 100, max: 50000, description: 'Worldwide · Sample service' },
  { id: 202, platform: 'Instagram', name: 'Post Likes', rate: 24, min: 100, max: 100000, description: 'Sample service' },
  { id: 301, platform: 'TikTok', name: 'Video Views', rate: 12, min: 500, max: 1000000, description: 'Sample service' },
  { id: 302, platform: 'TikTok', name: 'Profile Followers', rate: 48, min: 100, max: 50000, description: 'Sample service' },
];
export const orders = [
  { id: 'SB-2048', service: 'Facebook Page Followers', qty: '2,000', charge: 84, status: 'Completed', date: 'Dec 24, 2026' },
  { id: 'SB-2047', service: 'TikTok Video Views', qty: '10,000', charge: 120, status: 'In progress', date: 'Dec 23, 2026' },
  { id: 'SB-2046', service: 'Instagram Post Likes', qty: '1,500', charge: 36, status: 'Pending', date: 'Dec 22, 2026' },
  { id: 'SB-2045', service: 'Facebook Post Reactions', qty: '3,000', charge: 84, status: 'Completed', date: 'Dec 20, 2026' },
];
export const peso = (amount: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 2 }).format(amount);
