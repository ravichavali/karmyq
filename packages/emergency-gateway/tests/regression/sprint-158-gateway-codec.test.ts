/** Sprint 158 (plan Task 7): the gateway's serial radio with the real Meshtastic codec on a fake pipe. */
import { create, fromBinary, toBinary } from '@bufbuild/protobuf';
import { Channel, Config, Mesh } from '@meshtastic/protobufs';
import { MeshtasticCodec } from '../../src/meshtasticCodec';
import { SerialMeshtasticRadio, StreamFrameReader, encodeStreamFrame, type SerialPipe } from '../../src/radioSerial';

const psk = new Uint8Array(32).fill(3);
const fromRadio = (v: Mesh.FromRadio['payloadVariant']) => encodeStreamFrame(toBinary(Mesh.FromRadioSchema, create(Mesh.FromRadioSchema, { payloadVariant: v })));

it('reads a real-schema configuration back over serial framing and sends a private packet', async () => {
  const writes: Mesh.ToRadio[] = [];
  let data: ((c: Uint8Array) => void) | null = null;
  const pipe: SerialPipe = {
    write: async (bytes) => {
      const m = fromBinary(Mesh.ToRadioSchema, new StreamFrameReader().push(bytes)[0]);
      writes.push(m);
      if (m.payloadVariant.case === 'wantConfigId') {
        const id = m.payloadVariant.value;
        const lora = create(Config.Config_LoRaConfigSchema, { region: Config.Config_LoRaConfig_RegionCode.US, usePreset: true });
        const ch = create(Channel.ChannelSchema, { index: 1, role: Channel.Channel_Role.SECONDARY, settings: create(Channel.ChannelSettingsSchema, { name: 'karmyq-e1', psk }) });
        const chunks = [fromRadio({ case: 'myInfo', value: create(Mesh.MyNodeInfoSchema, { myNodeNum: 9 }) }),
          fromRadio({ case: 'config', value: create(Config.ConfigSchema, { payloadVariant: { case: 'lora', value: lora } }) }),
          fromRadio({ case: 'channel', value: ch }), fromRadio({ case: 'configCompleteId', value: id })];
        setImmediate(() => data?.(Buffer.concat(chunks)));
      }
    },
    onData: (h) => { data = h; },
    onClose: () => undefined,
  };
  const radio = new SerialMeshtasticRadio(pipe, new MeshtasticCodec());
  expect(await radio.readConfig(1)).toEqual({ region: 'US', channel: { enabled: true, name: 'karmyq-e1', psk } });
  await radio.send(1, Uint8Array.of(1, 2, 3));
  expect(writes.map((w) => w.payloadVariant.case)).toEqual(['wantConfigId', 'packet']);
});
