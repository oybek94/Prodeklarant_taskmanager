import { describe, expect, it } from 'vitest';
import { pickVehicleSuggestions } from '../utils/vehicle-suggestions';

const rows = (...values: unknown[]) => values.map((vehicleNumber) => ({ additionalInfo: { vehicleNumber } }));

describe('pickVehicleSuggestions', () => {
  it("6 belgidan kam bo'lsa taklif yo'q (ajratgichlar sanalmaydi)", () => {
    expect(pickVehicleSuggestions(rows('40232BAA'), '40232')).toEqual([]);
    expect(pickVehicleSuggestions(rows('40232BAA'), '40232/ ')).toEqual([]);
  });

  it('registrdan qatʼi nazar mos keladi, takrorlar bitta qoladi', () => {
    expect(pickVehicleSuggestions(rows('40232BAA/509685AA', '40232baa / 509685aa', '50328MBA'), '40232b')).toEqual([
      '40232BAA/509685AA',
    ]);
  });

  it('boshidan mos kelgan pritsep bo‘yicha mosidan oldin turadi', () => {
    expect(pickVehicleSuggestions(rows('40232BAA/509685AA', '509685AA'), '509685')).toEqual([
      '509685AA',
      '40232BAA/509685AA',
    ]);
  });

  it("kirillcha, bo'sh va noto'g'ri yozuvlar tushib qoladi", () => {
    const bad = [{ additionalInfo: null }, { additionalInfo: [] }, ...rows(5, '', '40232BАА')];
    expect(pickVehicleSuggestions(bad, '40232B')).toEqual([]);
  });

  it("ko'pi bilan 8 ta", () => {
    expect(pickVehicleSuggestions(rows(...Array.from({ length: 20 }, (_, i) => `40232B${i}`)), '40232B')).toHaveLength(8);
  });
});
