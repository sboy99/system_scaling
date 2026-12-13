/** Prepares storage at boot. Safe to call repeatedly. */
export interface Initializable {
  initialize(): Promise<void>;
}
