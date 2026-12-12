// The native date and time picker speaks the phone's local time. Only the digits are passed to it
// and read back, and they are always meant as IST, so the phone's time zone never shifts anything.

const two = (n: number) => String(n).padStart(2, '0');

/** The value to open the picker on, for a date (YYYY-MM-DD) and time (HH:mm). */
export function pickerValue(day: string, time = '00:00'): Date {
  const [year, month, date] = day.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, month - 1, date, hours, minutes);
}

export function pickedDay(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function pickedTime(date: Date): string {
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}
