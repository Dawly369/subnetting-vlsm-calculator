# Subnetting & VLSM Calculator

A small IPv4 tool for working out subnets by hand and planning a VLSM layout.
Plain HTML, CSS and JavaScript with no libraries and no build step. Open
`index.html` and it runs, including offline.

## What it does

**Subnet calculator.** Give an address and a prefix length, or an address and a
number of hosts, and it returns the network address, broadcast address, subnet
mask, wildcard mask, first and last usable host, and the total and usable
address counts. The address and mask are also shown in binary.

**VLSM planner.** Give a base network and a list of subnets with host counts.
The subnets are sorted largest first and allocated from the bottom of the
network upwards, which is the usual way to keep the big blocks aligned. The
result is a table of prefix, network, mask, usable range, broadcast and the
free space left after each subnet. If the requirements do not fit, it says how
many addresses are missing instead of producing a wrong plan.

**Practice mode.** Random questions: find the network address, find the
broadcast address, find the first usable host, count usable hosts in a prefix,
or pick the prefix for a given number of hosts. Answers are marked with a short
explanation, and the score keeps running until it is reset.

## Running it

Download the folder, then open `index.html` in a browser. That is all: the
scripts are loaded with ordinary `<script>` tags, so it works straight from
disk without a local server.

## Worked examples

### 1. A single subnet

Address `192.168.10.25`, prefix `26`:

- Network address: 192.168.10.0
- Broadcast address: 192.168.10.63
- Subnet mask: 255.255.255.192
- Wildcard mask: 0.0.0.63
- Usable range: 192.168.10.1 - 192.168.10.62
- Usable hosts: 62

The same answer comes back if you enter 50 hosts instead of the prefix: 50
hosts need 52 addresses, the next block size is 64, and 64 addresses is a /26.

### 2. A VLSM plan

Base network `192.168.10.0/24`, with four subnets:

| Subnet | Hosts | Prefix | Network | Range | Broadcast |
| --- | --- | --- | --- | --- | --- |
| Sales | 50 | /26 | 192.168.10.0 | .1 - .62 | 192.168.10.63 |
| Engineering | 25 | /27 | 192.168.10.64 | .65 - .94 | 192.168.10.95 |
| Guest | 10 | /28 | 192.168.10.96 | .97 - .110 | 192.168.10.111 |
| Link to ISP | 2 | /30 | 192.168.10.112 | .113 - .114 | 192.168.10.115 |

That uses 116 of the 256 addresses, so 140 are left: 192.168.10.116 to
192.168.10.255.

### 3. When it does not fit

Base `192.168.10.0/24` with hosts 100, 80 and 60 needs blocks of 128, 128 and
64, which is 320 addresses. The planner refuses the plan and reports that 64
addresses are missing, rather than overlapping the subnets.

## Files

- `index.html` - the three panels
- `styles.css` - layout and the phone-width table layout
- `js/net.js` - address parsing, subnet maths, VLSM allocation
- `js/practice.js` - question generation and answer checking
- `js/app.js` - reading the forms and drawing the results

## Limits

IPv4 only. Host counts are sized with the classic rule that a subnet loses its
network and broadcast addresses, so 2 hosts means a /30; /31 and /32 are
reported in the calculator but are not used for sizing. The planner assumes
the base network is already correctly sized and does not check it against a
router's actual interface configuration.
