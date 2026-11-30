/** What the browser may know about a signed-in estate agency (Realt AI Work). */
export interface BrokerOfficeInfo {
  id: string;
  name: string;
  /** The town the agency works in; the chat searches here automatically. */
  city: string;
  latitude: number;
  longitude: number;
}
