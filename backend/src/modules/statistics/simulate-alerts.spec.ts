import { parseSimulationOptions, simulateAlerts } from '../../../scripts/simulate-alerts';

describe('bounded alert simulator', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['--count', '0'],
    ['--count', '1001'],
    ['--count', '1.5'],
    ['--interval-ms', '0'],
    ['--mode', 'auto'],
    ['--unknown', '1'],
    ['--count'],
    ['--count', '1', '--count', '2'],
    ['--base-url', 'http://user:password@localhost'],
    ['--base-url', 'https://example.test/path'],
  ])('rejects invalid options %j', (...args: string[]) => {
    expect(() => parseSimulationOptions(args)).toThrow();
  });

  it('sends only the documented payload/header and does not print the API key', async () => {
    const mock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 201 }));
    const report = jest.fn();
    const key = 'a'.repeat(32);
    const options = parseSimulationOptions(['--count', '1']);
    expect(await simulateAlerts(options, key, undefined, report)).toBe(1);
    const [url, init] = mock.mock.calls[0];
    expect(url).toBe('http://localhost:3001/api/v1/alerts/automated');
    expect(init?.headers).toMatchObject({ 'x-api-key': key });
    expect(JSON.parse(init?.body as string) as object).toMatchObject({
      incidentTypeCode: 'SECURITY',
    });
    expect(JSON.stringify(report.mock.calls)).not.toContain(key);
  });

  it('stops without retrying non-201 HTTP responses', async () => {
    const mock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 429 }));
    await expect(simulateAlerts(parseSimulationOptions([]), 'a'.repeat(32))).rejects.toThrow(
      'HTTP 429',
    );
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it('requires a key before sending, and respects cancellation', async () => {
    const mock = jest.spyOn(globalThis, 'fetch');
    await expect(simulateAlerts(parseSimulationOptions([]), '')).rejects.toThrow('ALERT_API_KEY');
    const controller = new AbortController();
    controller.abort();
    await expect(
      simulateAlerts(parseSimulationOptions([]), 'a'.repeat(32), controller.signal),
    ).rejects.toThrow();
    expect(mock).not.toHaveBeenCalled();
  });
});
