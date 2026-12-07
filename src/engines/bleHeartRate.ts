import type { BleHrMetrics } from '../types';

type BleListener = (metrics: BleHrMetrics) => void;

interface BluetoothDeviceLike {
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<BluetoothServerLike>;
    disconnect: () => void;
  };
  addEventListener: (type: string, listener: () => void) => void;
}

interface BluetoothServerLike {
  getPrimaryService: (service: string) => Promise<{
    getCharacteristic: (char: string) => Promise<{
      startNotifications: () => Promise<void>;
      addEventListener: (type: string, listener: (ev: { target: { value: DataView } }) => void) => void;
    }>;
  }>;
}

/**
 * Connects to standard Bluetooth Low Energy (BLE) Heart Rate monitors / smartwatches
 * broadcasting GATT Heart Rate Service (0x180D) & Measurement (0x2A37).
 * Parses true BPM and RR-intervals (1/1024s resolution) to calculate clinical RMSSD HRV.
 */
export class BleHeartRateClient {
  private device: BluetoothDeviceLike | null = null;
  private rrHistoryMs: number[] = [];
  private listener: BleListener;
  private state: BleHrMetrics = {
    supported: typeof navigator !== 'undefined' && 'bluetooth' in navigator,
    connected: false,
    deviceName: null,
    bpm: 0,
    hrvRmssdMs: 0,
    lastUpdatedAt: null,
  };

  constructor(listener: BleListener) {
    this.listener = listener;
  }

  public getState(): BleHrMetrics {
    return { ...this.state };
  }

  public async connect(): Promise<void> {
    const nav = navigator as unknown as {
      bluetooth?: {
        requestDevice: (opts: { filters: Array<{ services: string[] }> }) => Promise<BluetoothDeviceLike>;
      };
    };
    if (!nav.bluetooth) {
      throw new Error('Web Bluetooth is not supported in this browser (use Chrome or Edge).');
    }

    const device = await nav.bluetooth.requestDevice({
      filters: [{ services: ['heart_rate'] }],
    });
    this.device = device;
    device.addEventListener('gattserverdisconnected', () => {
      this.state = {
        ...this.state,
        connected: false,
      };
      this.listener(this.getState());
    });

    const server = await device.gatt?.connect();
    if (!server) {
      throw new Error('Unable to connect to GATT server on device.');
    }

    const service = await server.getPrimaryService('heart_rate');
    const characteristic = await service.getCharacteristic('heart_rate_measurement');
    await characteristic.startNotifications();

    characteristic.addEventListener('characteristicvaluechanged', (event) => {
      this.parseMeasurement(event.target.value);
    });

    this.state = {
      ...this.state,
      connected: true,
      deviceName: device.name || 'BLE Heart Rate Sensor',
    };
    this.listener(this.getState());
  }

  public disconnect(): void {
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.device = null;
    this.rrHistoryMs = [];
    this.state = {
      ...this.state,
      connected: false,
      deviceName: null,
      bpm: 0,
      hrvRmssdMs: 0,
    };
    this.listener(this.getState());
  }

  private parseMeasurement(value: DataView): void {
    const flags = value.getUint8(0);
    const is16BitHr = (flags & 0x01) !== 0;
    const hasEnergyExpended = (flags & 0x08) !== 0;
    const hasRrInterval = (flags & 0x10) !== 0;

    let offset = 1;
    const bpm = is16BitHr ? value.getUint16(offset, true) : value.getUint8(offset);
    offset += is16BitHr ? 2 : 1;

    if (hasEnergyExpended) {
      offset += 2;
    }

    if (hasRrInterval) {
      while (offset + 1 < value.byteLength) {
        const rrRaw = value.getUint16(offset, true);
        offset += 2;
        const rrMs = (rrRaw / 1024) * 1000;
        if (rrMs >= 300 && rrMs <= 1500) {
          this.rrHistoryMs.push(rrMs);
          if (this.rrHistoryMs.length > 24) {
            this.rrHistoryMs.shift();
          }
        }
      }
    }

    let rmssd = this.state.hrvRmssdMs;
    if (this.rrHistoryMs.length >= 4) {
      let sqSum = 0;
      for (let i = 1; i < this.rrHistoryMs.length; i++) {
        const d = this.rrHistoryMs[i] - this.rrHistoryMs[i - 1];
        sqSum += d * d;
      }
      rmssd = Math.round(Math.sqrt(sqSum / (this.rrHistoryMs.length - 1)));
    }

    this.state = {
      ...this.state,
      connected: true,
      bpm,
      hrvRmssdMs: rmssd,
      lastUpdatedAt: Date.now(),
    };
    this.listener(this.getState());
  }
}
