/**
 * Remotion render config. This project is a build-time asset producer — the web
 * app imports nothing from here, it just consumes the rendered files in
 * apps/web/public/hero/.
 */
import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
// The hero plays muted and looping in a <video>; an audio track would only add
// bytes to something no one can hear.
Config.setCodec('h264');
