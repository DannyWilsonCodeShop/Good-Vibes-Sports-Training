import { describe, it, expect } from 'vitest';
import { isCancelError, isDeniedError, PermissionDeniedError } from './camera';

describe('camera error classification', () => {
  it('detects plugin cancel errors', () => {
    expect(isCancelError(new Error('User cancelled photos app'))).toBe(true);
    expect(isCancelError(new Error('boom'))).toBe(false);
  });
  it('detects permission denial', () => {
    expect(isDeniedError(new Error('User denied access to camera'))).toBe(true);
    expect(isDeniedError(new Error('boom'))).toBe(false);
  });
  it('PermissionDeniedError carries source and Settings guidance', () => {
    const e = new PermissionDeniedError('camera');
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe('PermissionDeniedError');
    expect(e.message).toContain('Settings');
  });
});
