/* Practice question generator and answer checking.
   Answers are compared as values, so 192.168.004.32 is not accepted
   but 255.255.255.192 and /26 both work for a prefix question. */
(function (global) {
  'use strict';

  var net = global.SubnetMath;

  function randomInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  function randomPrefix(min, max) {
    return randomInt(min, max);
  }

  function randomHostAddress(prefix) {
    // Stay inside the private ranges so the questions look familiar.
    var block = Math.pow(2, 32 - prefix);
    var ranges = [
      { base: 0x0a000000, size: Math.pow(2, 24) }, // 10.0.0.0/8
      { base: 0xac100000, size: Math.pow(2, 20) }, // 172.16.0.0/12
      { base: 0xc0a80000, size: Math.pow(2, 16) }  // 192.168.0.0/16
    ].filter(function (range) { return range.size >= block; });

    var range = ranges[randomInt(0, ranges.length - 1)];
    var slots = Math.floor(range.size / block);
    var network = range.base + randomInt(0, slots - 1) * block;
    var offset = block > 2 ? randomInt(1, block - 2) : 1;
    return (network + offset) >>> 0;
  }

  function networkOf(value, prefix) {
    return (value & net.maskFromPrefix(prefix)) >>> 0;
  }

  function explainNetwork(value, prefix) {
    var size = net.blockSize(prefix);
    var network = networkOf(value, prefix);
    var broadcast = network + size - 1;
    return 'A /' + prefix + ' holds ' + size + ' addresses per block. The block that contains ' +
      net.formatAddress(value) + ' runs from ' + net.formatAddress(network) + ' to ' +
      net.formatAddress(broadcast) + '.';
  }

  function buildQuestion() {
    var type = randomInt(1, 5);
    var prefix, value, network, size;

    if (type === 1 || type === 2 || type === 3) {
      prefix = randomPrefix(16, 30);
      value = randomHostAddress(prefix);
      network = networkOf(value, prefix);
      size = net.blockSize(prefix);

      if (type === 1) {
        return {
          type: 'address',
          prompt: 'What is the network address for ' + net.formatAddress(value) + '/' + prefix + '?',
          answer: net.formatAddress(network),
          kind: 'address',
          explanation: explainNetwork(value, prefix)
        };
      }
      if (type === 2) {
        return {
          type: 'address',
          prompt: 'What is the broadcast address of ' + net.formatAddress(value) + '/' + prefix + '?',
          answer: net.formatAddress(network + size - 1),
          kind: 'address',
          explanation: explainNetwork(value, prefix) + ' The broadcast is the last address in that block.'
        };
      }
      return {
        type: 'address',
        prompt: 'What is the first usable host address in ' + net.formatAddress(value) + '/' + prefix + '?',
        answer: net.formatAddress(network + 1),
        kind: 'address',
        explanation: explainNetwork(value, prefix) + ' The network address cannot be assigned, so the first usable one is one above it.'
      };
    }

    if (type === 4) {
      prefix = randomPrefix(24, 30);
      return {
        type: 'count',
        prompt: 'How many usable hosts does a /' + prefix + ' subnet have?',
        answer: String(net.usableHosts(prefix)),
        kind: 'count',
        explanation: 'A /' + prefix + ' has ' + net.blockSize(prefix) + ' addresses. Take away the network and broadcast addresses and ' +
          net.usableHosts(prefix) + ' are left for hosts.'
      };
    }

    var hosts = randomInt(5, 120);
    var chosen = net.prefixForHosts(hosts).prefix;
    return {
      type: 'prefix',
      prompt: 'Which prefix length gives you at least ' + hosts + ' usable hosts?',
      answer: String(chosen),
      kind: 'prefix',
      explanation: hosts + ' hosts need ' + (hosts + 2) + ' addresses with the network and broadcast included. The next block size up is ' +
        net.blockSize(chosen) + ', which is a /' + chosen + ' and leaves ' + net.usableHosts(chosen) + ' usable addresses.'
    };
  }

  function checkAddress(text) {
    var parsed = net.parseAddress(text);
    return parsed.error ? null : parsed.value;
  }

  function checkPrefix(text) {
    var raw = String(text).trim().replace(/^\//, '');
    if (raw === '') {
      return null;
    }
    if (/^\d{1,2}$/.test(raw)) {
      var n = Number(raw);
      return n <= 32 ? n : null;
    }
    if (raw.indexOf('.') !== -1) {
      var mask = net.parseAddress(raw);
      if (mask.error) {
        return null;
      }
      var bits = net.prefixFromMask(mask.value);
      // Reject masks with holes in them, such as 255.0.255.0.
      return net.maskFromPrefix(bits) === mask.value ? bits : null;
    }
    return null;
  }

  function check(question, text) {
    var raw = String(text == null ? '' : text).trim();
    if (raw === '') {
      return { correct: false, invalid: true, message: 'Type an answer first.' };
    }

    if (question.kind === 'address') {
      var value = checkAddress(raw);
      if (value === null) {
        return { correct: false, invalid: true, message: 'That is not a valid IPv4 address. Use four octets, 0 to 255 each.' };
      }
      var expected = checkAddress(question.answer);
      if (value === expected) {
        return { correct: true, message: 'Correct. ' + question.explanation };
      }
      return {
        correct: false,
        message: 'Not quite. The answer is ' + question.answer + '. ' + question.explanation
      };
    }

    if (question.kind === 'count') {
      if (!/^\d+$/.test(raw)) {
        return { correct: false, invalid: true, message: 'Type the number of usable hosts as digits.' };
      }
      if (Number(raw) === Number(question.answer)) {
        return { correct: true, message: 'Correct. ' + question.explanation };
      }
      return {
        correct: false,
        message: 'Not quite. The answer is ' + question.answer + '. ' + question.explanation
      };
    }

    var prefix = checkPrefix(raw);
    if (prefix === null) {
      return { correct: false, invalid: true, message: 'Type a prefix length such as 26, or the mask such as 255.255.255.192.' };
    }
    if (prefix === Number(question.answer)) {
      return { correct: true, message: 'Correct. ' + question.explanation };
    }
    return {
      correct: false,
      message: 'Not quite. The answer is /' + question.answer + '. ' + question.explanation
    };
  }

  global.SubnetPractice = {
    buildQuestion: buildQuestion,
    check: check
  };
})(this);
