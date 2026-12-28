/* Wiring for the three panels. All rendering goes through the DOM API
   so anything typed into the form is shown as text, never as markup. */
(function () {
  'use strict';

  var net = window.SubnetMath;
  var practice = window.SubnetPractice;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function showMessage(container, kind, text) {
    clear(container);
    var box = el('div', 'message message-' + kind, text);
    container.appendChild(box);
    container.hidden = false;
  }

  /* ---- tabs ---- */

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));

  function selectPanel(id) {
    tabs.forEach(function (tab) {
      var active = tab.getAttribute('data-panel') === id;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      document.getElementById(tab.getAttribute('data-panel')).classList.toggle('is-active', active);
    });
  }

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      selectPanel(tab.getAttribute('data-panel'));
    });
  });

  /* ---- subnet calculator ---- */

  var calcForm = document.getElementById('calc-form');
  var calcAddress = document.getElementById('calc-address');
  var calcPrefix = document.getElementById('calc-prefix');
  var calcHosts = document.getElementById('calc-hosts');
  var calcPrefixField = document.getElementById('calc-prefix-field');
  var calcHostsField = document.getElementById('calc-hosts-field');
  var calcOutput = document.getElementById('calc-output');

  function calcMode() {
    var checked = calcForm.querySelector('input[name="calc-mode"]:checked');
    return checked ? checked.value : 'prefix';
  }

  function syncCalcMode() {
    var byHosts = calcMode() === 'hosts';
    calcPrefixField.classList.toggle('is-hidden', byHosts);
    calcHostsField.classList.toggle('is-hidden', !byHosts);
  }

  calcForm.addEventListener('change', function (event) {
    if (event.target.name === 'calc-mode') syncCalcMode();
  });

  function factList(rows) {
    var list = el('dl', 'facts');
    rows.forEach(function (row) {
      list.appendChild(el('dt', null, row[0]));
      list.appendChild(el('dd', row[2] ? row[2] : null, row[1]));
    });
    return list;
  }

  /* Each octet is its own inline block so a narrow screen can wrap
     between octets instead of cutting the line off. */
  function binaryCode(text) {
    var code = el('code');
    text.split('.').forEach(function (octet, index) {
      if (index > 0) {
        code.appendChild(document.createTextNode('.'));
        code.appendChild(document.createElement('wbr'));
      }
      code.appendChild(el('span', 'octet', octet));
    });
    return code;
  }

  function binaryBlock(info) {
    var box = el('div', 'binary');
    box.appendChild(el('p', 'binary-title', 'In binary'));
    [
      ['Address', info.binary.address],
      ['Mask', info.binary.mask],
      ['Network', info.binary.network]
    ].forEach(function (row) {
      var line = el('div', 'binary-line');
      line.appendChild(el('span', 'binary-label', row[0]));
      line.appendChild(binaryCode(row[1]));
      box.appendChild(line);
    });
    return box;
  }

  function renderCalc() {
    var address = net.parseAddress(calcAddress.value);
    if (address.error) {
      showMessage(calcOutput, 'error', address.error);
      return;
    }

    var prefix;
    var note = '';

    if (calcMode() === 'hosts') {
      var rawHosts = calcHosts.value.trim();
      if (rawHosts === '') {
        showMessage(calcOutput, 'error', 'Enter how many hosts you need.');
        return;
      }
      var hosts = Number(rawHosts);
      if (!isFinite(hosts) || Math.floor(hosts) !== hosts || hosts < 1) {
        showMessage(calcOutput, 'error', 'The host count must be a whole number, 1 or more.');
        return;
      }
      var sized = net.prefixForHosts(hosts);
      if (sized.error) {
        showMessage(calcOutput, 'error', sized.error);
        return;
      }
      prefix = sized.prefix;
      note = hosts + (hosts === 1 ? ' host needs ' : ' hosts need ') + 'a /' + prefix +
        ', which has ' + net.usableHosts(prefix) + ' usable addresses.';
    } else {
      var parsedPrefix = net.parsePrefix(calcPrefix.value);
      if (parsedPrefix.error) {
        showMessage(calcOutput, 'error', parsedPrefix.error);
        return;
      }
      prefix = parsedPrefix.prefix;
    }

    var info = net.describe(address.value, prefix);

    clear(calcOutput);
    calcOutput.hidden = false;

    var head = el('p', 'output-title');
    head.appendChild(el('span', 'mono', info.network + '/' + prefix));
    head.appendChild(document.createTextNode(
      info.onNetworkBoundary
        ? ' — this is the network address itself.'
        : ' — ' + info.address + ' is a host address inside this subnet.'
    ));
    calcOutput.appendChild(head);

    calcOutput.appendChild(factList([
      ['Network address', info.network],
      ['Broadcast address', info.broadcast],
      ['Subnet mask', info.mask],
      ['Wildcard mask', info.wildcard],
      ['First usable host', info.firstHost],
      ['Last usable host', info.lastHost],
      ['Total addresses', info.total.toLocaleString('en-US')],
      ['Usable hosts', info.usable.toLocaleString('en-US')]
    ]));

    if (note) {
      calcOutput.appendChild(el('p', 'note', note));
    }
    if (prefix === 31) {
      calcOutput.appendChild(el('p', 'note', 'A /31 is used for point-to-point links. Both addresses can be assigned.'));
    }
    if (prefix === 32) {
      calcOutput.appendChild(el('p', 'note', 'A /32 is a single host route. There is no broadcast address in use.'));
    }

    calcOutput.appendChild(binaryBlock(info));
  }

  calcForm.addEventListener('submit', function (event) {
    event.preventDefault();
    renderCalc();
  });

  /* ---- VLSM planner ---- */

  var vlsmForm = document.getElementById('vlsm-form');
  var vlsmBase = document.getElementById('vlsm-base');
  var vlsmRows = document.getElementById('vlsm-rows');
  var vlsmAdd = document.getElementById('vlsm-add');
  var vlsmOutput = document.getElementById('vlsm-output');

  function addRow(name, hosts) {
    var row = el('div', 'row');
    var nameField = el('div', 'row-field');
    var nameInput = el('input');
    nameInput.type = 'text';
    nameInput.className = 'row-name';
    nameInput.placeholder = 'Subnet name';
    nameInput.setAttribute('aria-label', 'Subnet name');
    nameInput.value = name || '';
    nameField.appendChild(nameInput);

    var hostsField = el('div', 'row-field row-hosts');
    var hostsInput = el('input');
    hostsInput.type = 'number';
    hostsInput.min = '1';
    hostsInput.step = '1';
    hostsInput.className = 'row-hosts-input';
    hostsInput.placeholder = 'Hosts';
    hostsInput.setAttribute('aria-label', 'Hosts needed');
    hostsInput.value = hosts === undefined ? '' : String(hosts);
    hostsField.appendChild(hostsInput);

    var remove = el('button', 'button button-quiet button-small', 'Remove');
    remove.type = 'button';
    remove.addEventListener('click', function () {
      row.parentNode.removeChild(row);
      if (!vlsmRows.children.length) addRow();
    });

    row.appendChild(nameField);
    row.appendChild(hostsField);
    row.appendChild(remove);
    vlsmRows.appendChild(row);
  }

  function readRows() {
    var rows = Array.prototype.slice.call(vlsmRows.children);
    var items = [];
    for (var i = 0; i < rows.length; i++) {
      var name = rows[i].querySelector('.row-name').value.trim();
      var hostsText = rows[i].querySelector('.row-hosts-input').value.trim();
      if (name === '' && hostsText === '') {
        continue;
      }
      if (hostsText === '') {
        return { error: 'Row ' + (i + 1) + ' has no host count. Add one or clear the row.' };
      }
      var hosts = Number(hostsText);
      if (!isFinite(hosts) || Math.floor(hosts) !== hosts || hosts < 1) {
        return { error: 'Row ' + (i + 1) + ' needs a whole number of hosts, 1 or more.' };
      }
      items.push({ name: name, hosts: hosts });
    }
    if (!items.length) {
      return { error: 'Add at least one subnet with a name and a host count.' };
    }
    return { items: items };
  }

  function vlsmTable(allocations) {
    var wrap = el('div', 'table-wrap');
    var table = el('table', 'data-table');

    var head = el('thead');
    var headRow = el('tr');
    ['Subnet', 'Hosts', 'Prefix', 'Network', 'Mask', 'Usable range', 'Broadcast', 'Free after'].forEach(function (label) {
      headRow.appendChild(el('th', null, label));
    });
    head.appendChild(headRow);
    table.appendChild(head);

    var body = el('tbody');
    allocations.forEach(function (item) {
      var tr = el('tr');
      var cells = [
        [item.name, ''],
        [item.hosts, 'num'],
        ['/' + item.prefix, 'mono'],
        [item.network, 'mono'],
        [item.mask, 'mono'],
        [item.range, 'mono range'],
        [item.broadcast, 'mono'],
        [item.freeAfter.toLocaleString('en-US'), 'num']
      ];
      cells.forEach(function (cell, index) {
        var td = el('td', cell[1] || null, cell[0]);
        td.setAttribute('data-label', ['Subnet', 'Hosts', 'Prefix', 'Network', 'Mask', 'Usable range', 'Broadcast', 'Free after'][index]);
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    table.appendChild(body);
    wrap.appendChild(table);
    return wrap;
  }

  function renderVlsm() {
    var base = net.parseNetwork(vlsmBase.value);
    if (base.error) {
      showMessage(vlsmOutput, 'error', base.error);
      return;
    }
    var rows = readRows();
    if (rows.error) {
      showMessage(vlsmOutput, 'error', rows.error);
      return;
    }
    var plan = net.planVlsm(vlsmBase.value, rows.items);
    if (plan.error) {
      showMessage(vlsmOutput, 'error', plan.error);
      return;
    }

    clear(vlsmOutput);
    vlsmOutput.hidden = false;

    var summary = el('p', 'output-title');
    summary.appendChild(el('span', 'mono', plan.base.network + '/' + plan.base.prefix));
    summary.appendChild(document.createTextNode(
      ' — ' + plan.base.total.toLocaleString('en-US') + ' addresses, ' +
      plan.allocations.length + (plan.allocations.length === 1 ? ' subnet' : ' subnets') + ' allocated.'
    ));
    vlsmOutput.appendChild(summary);

    if (plan.normalized) {
      vlsmOutput.appendChild(el('p', 'note',
        'The base address you typed was not on a network boundary, so planning started at ' +
        plan.base.network + '/' + plan.base.prefix + '.'));
    }

    vlsmOutput.appendChild(vlsmTable(plan.allocations));

    if (plan.free.count > 0) {
      vlsmOutput.appendChild(el('p', 'note',
        'Free space: ' + plan.free.start + ' - ' + plan.free.end + ' (' +
        plan.free.count.toLocaleString('en-US') + (plan.free.count === 1 ? ' address' : ' addresses') + ').'));
    } else {
      vlsmOutput.appendChild(el('p', 'note', 'No free addresses left in this network.'));
    }
  }

  vlsmForm.addEventListener('submit', function (event) {
    event.preventDefault();
    renderVlsm();
  });

  vlsmAdd.addEventListener('click', function () {
    addRow();
  });

  /* ---- practice ---- */

  var practiceForm = document.getElementById('practice-form');
  var practiceQuestion = document.getElementById('practice-question');
  var practiceAnswer = document.getElementById('practice-answer');
  var practiceFeedback = document.getElementById('practice-feedback');
  var practiceScore = document.getElementById('practice-score');
  var practiceNext = document.getElementById('practice-next');
  var practiceReset = document.getElementById('practice-reset');
  var practiceCheck = document.getElementById('practice-check');

  var state = { question: null, correct: 0, total: 0, answered: false };

  function updateScore() {
    var text = 'Score: ' + state.correct + ' / ' + state.total;
    if (state.total > 0) {
      text += ' (' + Math.round((state.correct / state.total) * 100) + '%)';
    }
    practiceScore.textContent = text;
  }

  function nextQuestion() {
    state.question = practice.buildQuestion();
    state.answered = false;
    practiceQuestion.textContent = state.question.prompt;
    practiceAnswer.value = '';
    practiceAnswer.disabled = false;
    practiceCheck.disabled = false;
    practiceFeedback.hidden = true;
    practiceFeedback.textContent = '';
    practiceFeedback.className = 'message';
    practiceAnswer.focus();
  }

  practiceForm.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!state.question || state.answered) {
      return;
    }
    var result = practice.check(state.question, practiceAnswer.value);
    if (result.invalid) {
      // A blank or unreadable answer is not counted as a wrong one.
      practiceFeedback.className = 'message message-error';
      practiceFeedback.textContent = result.message;
      practiceFeedback.hidden = false;
      return;
    }
    state.answered = true;
    state.total += 1;
    if (result.correct) {
      state.correct += 1;
    }
    practiceFeedback.className = 'message ' + (result.correct ? 'message-ok' : 'message-error');
    practiceFeedback.textContent = result.message;
    practiceFeedback.hidden = false;
    practiceAnswer.disabled = true;
    practiceCheck.disabled = true;
    updateScore();
    practiceNext.focus();
  });

  practiceNext.addEventListener('click', nextQuestion);

  practiceReset.addEventListener('click', function () {
    state.correct = 0;
    state.total = 0;
    updateScore();
    nextQuestion();
  });

  /* ---- start ---- */

  syncCalcMode();
  renderCalc();
  addRow();
  addRow();
  addRow();
  updateScore();
  nextQuestion();
})();
