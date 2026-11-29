import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rewriteUdp } from '../scripts/configure-f1.mjs';

test('updates UDP while preserving unrelated game settings and formatting', () => {
  const input = "<?xml version='1.0'?>\r\n<config><!-- keep --><motion><udp marker='a>b' enabled = 'false' port='20777' yourTelemetry='restricted' /><dbox enabled='false'/></motion></config>";
  const expected = input.replace("enabled = 'false' port='20777' yourTelemetry='restricted'", "enabled = 'true' port='20779' yourTelemetry='restricted' broadcast=\"false\" ip=\"127.0.0.1\" sendRate=\"20\" format=\"2025\"");
  const actual = rewriteUdp(input, 20779);
  assert.equal(actual, expected);
  assert.equal(rewriteUdp(actual, 20779), actual);
});

test('rejects ambiguous, malformed, and DTD-based configurations', () => {
  assert.throws(() => rewriteUdp('<motion><udp/><udp/></motion>', 20777), /motion\/udp/);
  assert.throws(() => rewriteUdp('<motion><udp></motion>', 20777));
  assert.throws(() => rewriteUdp('<!DOCTYPE motion><motion><udp/></motion>', 20777), /DOCTYPE/);
});
