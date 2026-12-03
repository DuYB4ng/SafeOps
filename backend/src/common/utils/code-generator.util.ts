const incidentDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function generateIncidentCode(createdAt: Date, sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 9999) {
    throw new RangeError('Incident sequence must be an integer from 1 to 9999.');
  }

  const [day, month, year] = incidentDate.format(createdAt).split('/');
  return `INC-${year}${month}${day}-${String(sequence).padStart(4, '0')}`;
}
