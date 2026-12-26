#!/usr/bin/env node
import {Command, Option, program} from "commander";
import {globalOptions, loginWithPairingCode, loginWithQrCode, logout, mudslideFooter} from "./whatsapp";
import {
    communityInfo,
    listCommunities,
    listGroupParticipants,
    listGroups,
    me,
    mutateGroup,
    sendFile,
    sendImage,
    sendLocation,
    sendMessage,
    sendPoll
} from "./commands";
import {bootstrap} from 'global-agent';
import signale from "signale";

const packageJson = require('../package.json');

process.on('unhandledRejection', (err: any) => {
    signale.error(err?.message || err);
    process.exit(1);
});

program.name('mudslide').version(packageJson.version);
program.option('-c, --cache <folder>', 'Override cache folder');

function increaseVerbosity(_: string, previous: string) {
    if (previous === 'silent') {
        globalOptions.logLevel = 'info';
        return 'info';
    } else if (previous === 'info') {
        globalOptions.logLevel = 'debug';
        return 'debug';
    } else {
        globalOptions.logLevel = 'trace';
        return 'trace';
    }
}

program.option('-v, --verbose', 'Increase verbosity', increaseVerbosity, 'silent');
program.on('option:cache', (folder) => process.env.MUDSLIDE_CACHE_FOLDER = folder);
program.option('--proxy', 'Use HTTP/HTTPS proxy');
program.on('option:proxy', () => {
    bootstrap();
    // @ts-ignore
    global.GLOBAL_AGENT.HTTP_PROXY = process.env.HTTP_PROXY;
    // @ts-ignore
    global.GLOBAL_AGENT.HTTPS_PROXY = process.env.HTTPS_PROXY;
});
program.addOption(
    new Option('--connect-timeout <ms>', 'Connection timeout').default(3_000).argParser(v => parseInt(v, 10)));
program.on('option:connect-timeout', (ms) => globalOptions.connectTimeoutMs = parseInt(ms, 10));
program.addOption(new Option('--query-timeout <ms>', 'Query timeout').default(6_000).argParser(v => parseInt(v, 10)));
program.on('option:query-timeout', (ms) => globalOptions.defaultQueryTimeoutMs = parseInt(ms, 10));
program.addOption(new Option('--timeout <sec>', 'Command timeout').default(60).argParser(parseInt));

program.hook('preAction', (command: Command) => {
    const timeout = command.getOptionValue('timeout');
    setTimeout(() => {
        signale.error('Action timed out');
        process.exit(1);
    }, timeout * 1000);
});

function configureBasicCommands() {
    program
        .command('login')
        .description('Login to WhatsApp')
        .option('--pairing-code', 'Use pairing code instead of QR code')
        .action((options) => options.pairingCode ? loginWithPairingCode() : loginWithQrCode());

    program
        .command('logout')
        .description('Logout from WhatsApp')
        .action(() => logout());

    program
        .command('me')
        .description('Show current user details')
        .action(() => me());
}

function addGeneralSendOptions(command: Command) {
    return command
        .option('--live-check', 'Verify the recipient exists on WhatsApp before sending')
        .option('--typing <ms>', 'Simulate typing indicator for the given duration (ms) before sending', parseInt)
        .option('--no-disappear', 'Do not apply the group\'s disappearing messages timer');
}

function configureSendCommands() {
    addGeneralSendOptions(program
        .command('send <recipient> <message>')
        .description('Send message'))
        .action((recipient, message, options) => sendMessage(recipient, message, options));

    addGeneralSendOptions(program
        .command('send-image <recipient> <file>')
        .option('--caption <text>', 'Caption text')
        .description('Send image file'))
        .action((recipient, file, options) => sendImage(recipient, file, options));

    addGeneralSendOptions(program
        .command('send-file <recipient> <file>')
        .option('--caption <text>', 'Caption text')
        .option('--type <document|audio|video>', 'File type', 'document')
        .description('Send file'))
        .action((recipient, file, options) => sendFile(recipient, file, options));

    program
        .command('send-location <recipient> <latitude> <longitude>')
        .allowUnknownOption()
        .option('--no-disappear', 'Do not apply the group\'s disappearing messages timer')
        .description('Send location')
        .action((recipient, latitude, longitude, options) => sendLocation(recipient, latitude, longitude, options));

    program
        .command('send-poll <recipient> <name>')
        .option('--no-disappear', 'Do not apply the group\'s disappearing messages timer')
        .option('--item <text>', 'Poll item (repeatable option)', (val, prev: Array<string>) => prev.concat([val]), [])
        .option('--selectable <count>', 'Number of selectable items', '1')
        .description('Send poll')
        .action((recipient, name, options) => sendPoll(recipient, name, options));
}

function configureGroupCommands() {
    program
        .command('groups')
        .description('List all your groups')
        .action(() => listGroups());

    program
        .command('list-group <group-id>')
        .description('List group participants')
        .action((groupId) => listGroupParticipants(groupId));

    program
        .command('add-to-group <group-id> <phone-number>')
        .allowUnknownOption()
        .description('Add group participant')
        .action((groupId, phoneNumber) => mutateGroup(groupId, phoneNumber, 'add'));

    program
        .command('remove-from-group <group-id> <phone-number>')
        .allowUnknownOption()
        .description('Remove group participant')
        .action((groupId, phoneNumber) => mutateGroup(groupId, phoneNumber, 'remove'));
}

function configureCommunityCommands() {
    program
        .command('communities')
        .description('List all your communities')
        .option('--admin-only', 'Only list communities you administer')
        .action((options) => listCommunities(options));

    program
        .command('community-info <community-id>')
        .description('Show community information')
        .action((communityId) => communityInfo(communityId));
}

configureBasicCommands();
configureSendCommands();
configureGroupCommands();
configureCommunityCommands();
program.addHelpText('after', `

Examples:
  send --help
  send me 'hello world'
  send-image 123456789-987654321@g.us pizza.png --caption 'How about Pizza?'
  send-file 123456789-987654321@g.us document.pdf --caption 'Please read'
  send-file me audio.mp3 --type audio
  send-poll 123456789-987654321@g.us 'Training on Friday' --item '🏓 Yeeeessss!' --item '👎 Nope.'

${mudslideFooter}`);

program.parse(process.argv);