export interface NamedObserver {
  readonly id: string;
  readonly name: string;
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
}

/** Curated zero-network ground observer presets for pass prediction (Stage 5). */
export const OBSERVER_CITIES: readonly NamedObserver[] = [
  { id: 'ahmedabad', name: 'Ahmedabad, IN', latitudeDeg: 23.0225, longitudeDeg: 72.5714 },
  { id: 'bengaluru', name: 'Bengaluru, IN', latitudeDeg: 12.9716, longitudeDeg: 77.5946 },
  { id: 'mumbai', name: 'Mumbai, IN', latitudeDeg: 19.076, longitudeDeg: 72.8777 },
  { id: 'delhi', name: 'New Delhi, IN', latitudeDeg: 28.6139, longitudeDeg: 77.209 },
  { id: 'london', name: 'London, UK', latitudeDeg: 51.5074, longitudeDeg: -0.1278 },
  { id: 'houston', name: 'Houston, US', latitudeDeg: 29.7604, longitudeDeg: -95.3698 },
  { id: 'cape-canaveral', name: 'Cape Canaveral, US', latitudeDeg: 28.3922, longitudeDeg: -80.6077 },
  { id: 'new-york', name: 'New York, US', latitudeDeg: 40.7128, longitudeDeg: -74.006 },
  { id: 'san-francisco', name: 'San Francisco, US', latitudeDeg: 37.7749, longitudeDeg: -122.4194 },
  { id: 'tokyo', name: 'Tokyo, JP', latitudeDeg: 35.6762, longitudeDeg: 139.6503 },
  { id: 'paris', name: 'Paris, FR', latitudeDeg: 48.8566, longitudeDeg: 2.3522 },
  { id: 'berlin', name: 'Berlin, DE', latitudeDeg: 52.52, longitudeDeg: 13.405 },
  { id: 'sydney', name: 'Sydney, AU', latitudeDeg: -33.8688, longitudeDeg: 151.2093 },
  { id: 'singapore', name: 'Singapore, SG', latitudeDeg: 1.3521, longitudeDeg: 103.8198 },
  { id: 'dubai', name: 'Dubai, AE', latitudeDeg: 25.2048, longitudeDeg: 55.2708 },
  { id: 'toronto', name: 'Toronto, CA', latitudeDeg: 43.6532, longitudeDeg: -79.3832 },
  { id: 'sao-paulo', name: 'São Paulo, BR', latitudeDeg: -23.5505, longitudeDeg: -46.6333 },
  { id: 'nairobi', name: 'Nairobi, KE', latitudeDeg: -1.2921, longitudeDeg: 36.8219 },
  { id: 'reykjavik', name: 'Reykjavik, IS', latitudeDeg: 64.1466, longitudeDeg: -21.9426 },
  { id: 'mcmurdo', name: 'McMurdo Station, AQ', latitudeDeg: -77.8419, longitudeDeg: 166.6863 },
];
