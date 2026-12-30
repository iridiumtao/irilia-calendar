import { fromHsl, toHsl } from './colorMath';

it('goes from a colour to its lightness and back', () => {
  for (const hex of ['#4B635F', '#EACAEE', '#F2C230', '#FFFFFF', '#000000']) {
    expect(fromHsl(...toHsl(hex))).toBe(hex);
  }
});
