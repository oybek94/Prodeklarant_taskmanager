/** 1240 → "1 240": o'zbekcha yozuvda minglik bo'shliq bilan ajratiladi */
export const formatCount = (value: number) => Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
