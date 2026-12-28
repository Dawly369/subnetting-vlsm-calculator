/* IPv4 parsing, subnet maths and VLSM allocation.
   Addresses are kept as unsigned 32-bit integers while working,
   and converted back to dotted text only for display. */
(function (global) {
  'use strict';

  var OCTET = /^\d{1,3}$/;

  function parseAddress(text) {
    var raw = String(text == null ? '' : text).trim();
    if (raw === '') {
      return { error: 'Enter an IPv4 address, for example 192.168.10.25.' };
    }
    var parts = raw.split('.');
    if (parts.length !== 4) {
      return { error: 'An IPv4 address has four octets separated by dots, like 192.168.10.25.' };
    }
    var value = 0;
    for (var i = 0; i < 4; i++) {
      var part = parts[i];
      if (!OCTET.test(part)) {
        return { error: 'Octet ' + (i + 1) + ' must be a number from 0 to 255.' };
      }
      if (part.length > 1 && part.charAt(0) === '0') {
        return { error: 'Octet ' + (i + 1) + ' has a leading zero. Write ' + Number(part) + ' instead of ' + part + '.' };
      }
      var n = Number(part);
      if (n > 255) {
        return { error: 'Octet ' + (i + 1) + ' is ' + n + '. Each octet can only go up to 255.' };
      }
      value = value * 256 + n;
    }
    return { value: value >>> 0 };
  }

  function formatAddress(value) {
    value = value >>> 0;
    return [
      (value >>> 24) & 255,
      (value >>> 16) & 255,
      (value >>> 8) & 255,
      value & 255
    ].join('.');
  }

  function maskFromPrefix(prefix) {
    return prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  }

  function prefixFromMask(mask) {
    var bits = 0;
    var m = mask >>> 0;
    while (m & 0x80000000) {
      bits++;
      m = (m << 1) >>> 0;
    }
    return bits;
  }

  function formatBinary(value) {
    var bits = (value >>> 0).toString(2);
    while (bits.length < 32) {
      bits = '0' + bits;
    }
    return bits.slice(0, 8) + '.' + bits.slice(8, 16) + '.' + bits.slice(16, 24) + '.' + bits.slice(24, 32);
  }

  function blockSize(prefix) {
    return Math.pow(2, 32 - prefix);
  }

  function usableHosts(prefix) {
    // A /31 is a point-to-point link and a /32 is a single address;
    // both are usable in full, every other prefix loses two addresses.
    if (prefix === 32) return 1;
    if (prefix === 31) return 2;
    return blockSize(prefix) - 2;
  }

  function prefixForHosts(hosts) {
    if (!isFinite(hosts) || hosts < 1) {
      return { error: 'Enter the number of hosts you need, 1 or more.' };
    }
    var bits = 2; // /30 is the smallest block that keeps two usable addresses
    while (Math.pow(2, bits) - 2 < hosts) {
      bits++;
      if (bits > 30) {
        return { error: 'That many hosts will not fit in one IPv4 subnet.' };
      }
    }
    return { prefix: 32 - bits };
  }

  function parsePrefix(text) {
    var raw = String(text == null ? '' : text).trim().replace(/^\//, '');
    if (raw === '') {
      return { error: 'Enter a prefix length from 0 to 32.' };
    }
    if (!/^\d{1,2}$/.test(raw)) {
      return { error: 'The prefix length must be a whole number from 0 to 32.' };
    }
    var prefix = Number(raw);
    if (prefix > 32) {
      return { error: 'A prefix length cannot be more than 32 for IPv4.' };
    }
    return { prefix: prefix };
  }

  function describe(ipValue, prefix) {
    var mask = maskFromPrefix(prefix);
    var network = (ipValue & mask) >>> 0;
    var broadcast = (network | (~mask >>> 0)) >>> 0;
    var total = blockSize(prefix);
    var usable = usableHosts(prefix);
    var firstHost = prefix >= 31 ? network : (network + 1) >>> 0;
    var lastHost = prefix >= 31 ? broadcast : (broadcast - 1) >>> 0;

    return {
      address: formatAddress(ipValue),
      prefix: prefix,
      network: formatAddress(network),
      broadcast: formatAddress(broadcast),
      mask: formatAddress(mask),
      wildcard: formatAddress(~mask >>> 0),
      firstHost: formatAddress(firstHost),
      lastHost: formatAddress(lastHost),
      total: total,
      usable: usable,
      onNetworkBoundary: network === ipValue,
      binary: {
        address: formatBinary(ipValue),
        mask: formatBinary(mask),
        network: formatBinary(network)
      }
    };
  }

  /* Splits "192.168.10.0/24" into its address and prefix. */
  function parseNetwork(text) {
    var raw = String(text == null ? '' : text).trim();
    if (raw === '') {
      return { error: 'Enter a base network with its prefix, for example 192.168.10.0/24.' };
    }
    if (raw.indexOf('/') === -1) {
      return { error: 'Add the prefix length after a slash, for example 192.168.10.0/24.' };
    }
    var pieces = raw.split('/');
    if (pieces.length !== 2) {
      return { error: 'Use one slash between the address and the prefix, for example 192.168.10.0/24.' };
    }
    var address = parseAddress(pieces[0]);
    if (address.error) {
      return { error: address.error };
    }
    var prefix = parsePrefix(pieces[1]);
    if (prefix.error) {
      return { error: prefix.error };
    }
    return { value: address.value, prefix: prefix.prefix };
  }

  /* Allocates the requested subnets largest first and reports what is left.
     `requirements` is an array of { name, hosts }. */
  function planVlsm(baseText, requirements) {
    var base = parseNetwork(baseText);
    if (base.error) {
      return { error: base.error };
    }

    if (!requirements.length) {
      return { error: 'Add at least one subnet with a host count.' };
    }

    var baseInfo = describe(base.value, base.prefix);
    var baseNetwork = (base.value & maskFromPrefix(base.prefix)) >>> 0;
    var baseBroadcast = baseNetwork + blockSize(base.prefix) - 1;

    var items = requirements.map(function (item, index) {
      return { name: item.name || 'Subnet ' + (index + 1), hosts: item.hosts };
    });

    // Largest first, so the big blocks get the low addresses and nothing
    // has to be shuffled around later.
    items.sort(function (a, b) { return b.hosts - a.hosts; });

    var allocations = [];
    var cursor = baseNetwork;
    var totalNeeded = 0;

    items.forEach(function (item) {
      var sized = prefixForHosts(item.hosts);
      if (!sized.error) {
        totalNeeded += blockSize(sized.prefix);
      }
    });

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var size = prefixForHosts(item.hosts);
      if (size.error) {
        return { error: 'Subnet "' + item.name + '": ' + size.error };
      }
      var prefix = size.prefix;
      var block = blockSize(prefix);

      if (prefix < base.prefix) {
        return {
          error: 'Subnet "' + item.name + '" needs ' + item.hosts + ' hosts, which takes a /' + prefix +
            '. That is larger than the base network ' + baseInfo.network + '/' + base.prefix + '.'
        };
      }

      if (cursor + block - 1 > baseBroadcast) {
        var missing = totalNeeded - blockSize(base.prefix);
        return {
          error: 'The subnets do not fit in ' + baseInfo.network + '/' + base.prefix + '. ' +
            'They need ' + totalNeeded + ' addresses in total and the network only has ' +
            blockSize(base.prefix) + ', so ' + missing + ' addresses are missing. ' +
            'Use a larger base network or ask for fewer hosts.'
        };
      }

      var network = cursor;
      var broadcast = cursor + block - 1;
      var info = describe(network, prefix);

      allocations.push({
        name: item.name,
        hosts: item.hosts,
        prefix: prefix,
        network: info.network,
        mask: info.mask,
        range: info.firstHost + ' - ' + info.lastHost,
        broadcast: info.broadcast,
        freeAfter: baseBroadcast - broadcast,
        size: block
      });

      cursor = broadcast + 1;
    }

    var freeStart = cursor;
    var freeCount = baseBroadcast - cursor + 1;

    return {
      base: {
        network: baseInfo.network,
        prefix: base.prefix,
        mask: baseInfo.mask,
        total: baseInfo.total,
        broadcast: baseInfo.broadcast
      },
      normalized: baseInfo.network !== baseInfo.address,
      allocations: allocations,
      used: cursor - baseNetwork,
      free: {
        count: freeCount,
        start: freeCount > 0 ? formatAddress(freeStart) : null,
        end: freeCount > 0 ? formatAddress(baseBroadcast) : null
      }
    };
  }

  global.SubnetMath = {
    parseAddress: parseAddress,
    parsePrefix: parsePrefix,
    parseNetwork: parseNetwork,
    formatAddress: formatAddress,
    maskFromPrefix: maskFromPrefix,
    prefixFromMask: prefixFromMask,
    formatBinary: formatBinary,
    blockSize: blockSize,
    usableHosts: usableHosts,
    prefixForHosts: prefixForHosts,
    describe: describe,
    planVlsm: planVlsm
  };
})(this);
