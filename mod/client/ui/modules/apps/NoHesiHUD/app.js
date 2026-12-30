angular.module('beamng.apps')
.directive('noHesiHud', ['$timeout', function ($timeout) {
  'use strict';

  return {
    templateUrl: '/ui/modules/apps/NoHesiHUD/app.html',
    replace: true,
    restrict: 'EA',
    scope: true,
    link: function (scope) {
      var toastTimer = null;
      var lastEventKey = null;
      var lastServerZoneId = '';

      scope.state = {
        active: true,
        score: 0,
        bestScore: 0,
        multiplier: 1.0,
        comboTimer: 0,
        comboDuration: 5.0,
        comboRatio: 0,
        comboPct: 0,
        speedKmh: 0,
        minScoreSpeedKmh: 80,
        nearMisses: 0,
        closeCalls: 0,
        isWrongWay: false,
        isSpeedDemon: false,
        trafficActive: false,
        trafficCount: 0,
        configuredTrafficCount: 12,
        trafficSpeedKmh: 110,
        presetId: 'nohesi_classic',
        starterVehicleEnabled: true,
        starterVehicleModel: 'etkc',
        spawnSlot: 0,
        spawnZones: [],
        activeSpawnZoneId: 'default',
        isMultiplayer: false,
        lastEvent: null,
        leaderboard: [],
        rivalDelta: null,
        perf: {
          fps: 0,
          boostTier: 0,
          adaptiveFpsEnabled: true,
          targetFps: 40,
          localMaxTraffic: 0,
          forceSimpleTraffic: false,
          lightHudMode: false,
          hasBackup: false
        },
        statusMessage: ''
      };

      scope.topLeaderboard = [];

      scope.ui = {
        drawer: null, // null | 'lb' | 'menu'
        selectedSpawnId: 'default',
        newSpawnName: ''
      };

      scope.presets = [
        { id: 'chill_cruise', label: 'Chill' },
        { id: 'nohesi_classic', label: 'Classic' },
        { id: 'insane_traffic', label: 'Insano' },
        { id: 'wrong_way_chaos', label: 'Chaos' }
      ];

      scope.trafficCaps = [
        { val: 0, label: 'Auto' },
        { val: 6, label: '6' },
        { val: 8, label: '8' },
        { val: 12, label: '12' }
      ];

      scope.toast = {
        visible: false,
        kind: 'info',
        label: '',
        points: 0
      };

      function showToast(ev) {
        if (!ev || !ev.label) {
          return;
        }
        scope.toast.kind = ev.kind || 'info';
        scope.toast.label = ev.label;
        scope.toast.points = Math.floor(Number(ev.points) || 0);
        scope.toast.visible = true;

        if (toastTimer) {
          $timeout.cancel(toastTimer);
        }
        toastTimer = $timeout(function () {
          scope.toast.visible = false;
          toastTimer = null;
        }, 2300);
      }

      function escapeLuaStr(str) {
        return String(str || '')
          .replace(/\\/g, '\\\\')
          .replace(/"/g, '\\"')
          .replace(/\r/g, '')
          .replace(/\n/g, ' ');
      }

      function runLua(expr) {
        if (typeof bngApi !== 'undefined' && bngApi && typeof bngApi.engineLua === 'function') {
          bngApi.engineLua('if extensions.nohesi_main then ' + expr + ' end');
        }
      }

      scope.formatNumber = function (num) {
        var n = Math.floor(Number(num) || 0);
        return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      };

      scope.formatMult = function (m) {
        var val = Number(m);
        if (!Number.isFinite(val) || val < 1) {
          val = 1.0;
        }
        return 'x' + val.toFixed(1);
      };

      scope.getMultTier = function () {
        var m = Number(scope.state.multiplier) || 1.0;
        if (m >= 8.0) { return 'tier-crimson'; }
        if (m >= 6.0) { return 'tier-gold'; }
        if (m >= 3.0) { return 'tier-violet'; }
        return 'tier-cyan';
      };

      scope.toggleDrawer = function (name) {
        scope.ui.drawer = (scope.ui.drawer === name) ? null : name;
      };

      scope.openHub = function () {
        if (typeof bngApi !== 'undefined' && bngApi && typeof bngApi.engineLua === 'function') {
          bngApi.engineLua('if extensions.nohesi_os and extensions.nohesi_os.openHub then extensions.nohesi_os.openHub() end');
        }
      };

      // Quick Panel actions
      scope.applyPreset = function (presetId) {
        runLua('extensions.nohesi_main.applyPreset("' + escapeLuaStr(presetId) + '")');
      };

      scope.adjustTrafficCount = function (delta) {
        var d = parseInt(delta, 10) || 0;
        runLua('extensions.nohesi_main.adjustTrafficCount(' + d + ')');
      };

      scope.adjustTrafficSpeed = function (delta) {
        var d = parseInt(delta, 10) || 0;
        runLua('extensions.nohesi_main.adjustTrafficSpeed(' + d + ')');
      };

      scope.spawnTraffic = function () {
        runLua('extensions.nohesi_main.spawnTraffic()');
      };

      scope.clearTraffic = function () {
        runLua('extensions.nohesi_main.clearTraffic()');
      };

      scope.resetRun = function () {
        runLua('extensions.nohesi_main.resetRun()');
      };

      scope.toggleActive = function () {
        runLua('extensions.nohesi_main.toggleActive()');
      };

      scope.teleportToSpawn = function () {
        var id = scope.ui.selectedSpawnId || scope.state.activeSpawnZoneId || 'default';
        runLua('extensions.nohesi_main.teleportToSpawn("' + escapeLuaStr(id) + '")');
      };

      scope.saveCurrentSpawn = function () {
        var name = String(scope.ui.newSpawnName || '').trim();
        runLua('extensions.nohesi_main.saveCurrentSpawn("' + escapeLuaStr(name) + '")');
        scope.ui.newSpawnName = '';
      };

      scope.respawnStarterCar = function () {
        runLua('extensions.nohesi_main.respawnStarterCar()');
      };

      scope.toggleAdaptiveFps = function () {
        runLua('extensions.nohesi_main.toggleAdaptiveFps()');
      };

      scope.setLocalTrafficCap = function (capVal) {
        var n = parseInt(capVal, 10) || 0;
        runLua('extensions.nohesi_main.setLocalTrafficCap(' + n + ')');
      };

      scope.restoreOriginalGraphics = function () {
        runLua('extensions.nohesi_main.restoreOriginalGraphics()');
      };

      var unbindUpdate = scope.$on('NoHesiUpdate', function (event, data) {
        if (!data || typeof data !== 'object') {
          return;
        }
        scope.$evalAsync(function () {
          scope.state.active = data.active !== false;
          scope.state.score = Math.floor(Number(data.score) || 0);
          scope.state.bestScore = Math.floor(Number(data.bestScore) || 0);
          scope.state.multiplier = Number.isFinite(Number(data.multiplier)) ? Number(data.multiplier) : 1.0;
          scope.state.comboTimer = Number(data.comboTimer) || 0;
          scope.state.comboDuration = Number(data.comboDuration) || 5.0;

          var ratio = Number(data.comboRatio);
          if (Number.isFinite(ratio)) {
            scope.state.comboRatio = Math.max(0, Math.min(1, ratio));
            scope.state.comboPct = Math.round(scope.state.comboRatio * 100);
          } else {
            scope.state.comboPct = Math.max(0, Math.min(100, Number(data.comboPct) || 0));
            scope.state.comboRatio = scope.state.comboPct / 100;
          }

          scope.state.speedKmh = Math.floor(Number(data.speedKmh) || 0);
          scope.state.minScoreSpeedKmh = Math.floor(Number(data.minScoreSpeedKmh) || 80);
          scope.state.nearMisses = Math.floor(Number(data.nearMisses) || 0);
          scope.state.closeCalls = Math.floor(Number(data.closeCalls) || 0);
          scope.state.isWrongWay = !!data.isWrongWay;
          scope.state.isSpeedDemon = !!data.isSpeedDemon;

          scope.state.trafficActive = !!data.trafficActive;
          scope.state.trafficCount = Math.floor(Number(data.trafficCount) || 0);
          scope.state.configuredTrafficCount = Math.floor(Number(data.configuredTrafficCount) || 12);
          scope.state.trafficSpeedKmh = Math.floor(Number(data.trafficSpeedKmh) || 110);
          scope.state.presetId = data.presetId || 'nohesi_classic';
          scope.state.starterVehicleEnabled = data.starterVehicleEnabled !== false;
          scope.state.starterVehicleModel = data.starterVehicleModel || 'etkc';
          scope.state.spawnSlot = Math.floor(Number(data.spawnSlot) || 0);
          scope.state.activeSpawnZoneId = data.activeSpawnZoneId || 'default';
          scope.state.isMultiplayer = !!data.isMultiplayer;
          scope.state.statusMessage = data.statusMessage || '';

          if (Array.isArray(data.spawnZones)) {
            scope.state.spawnZones = data.spawnZones;
          }

          if (scope.state.activeSpawnZoneId && scope.state.activeSpawnZoneId !== lastServerZoneId) {
            lastServerZoneId = scope.state.activeSpawnZoneId;
            scope.ui.selectedSpawnId = scope.state.activeSpawnZoneId;
          }

          scope.state.leaderboard = Array.isArray(data.leaderboard) ? data.leaderboard : [];
          scope.topLeaderboard = scope.state.leaderboard.slice(0, 5);
          scope.state.rivalDelta = (data.rivalDelta && typeof data.rivalDelta === 'object' && data.rivalDelta.targetName)
            ? data.rivalDelta
            : null;

          if (data.perf && typeof data.perf === 'object') {
            scope.state.perf.fps = Math.floor(Number(data.perf.fps) || 0);
            scope.state.perf.boostTier = Math.floor(Number(data.perf.boostTier) || 0);
            scope.state.perf.adaptiveFpsEnabled = data.perf.adaptiveFpsEnabled !== false;
            scope.state.perf.targetFps = Math.floor(Number(data.perf.targetFps) || 40);
            scope.state.perf.localMaxTraffic = Math.floor(Number(data.perf.localMaxTraffic) || 0);
            scope.state.perf.forceSimpleTraffic = !!data.perf.forceSimpleTraffic;
            scope.state.perf.lightHudMode = !!data.perf.lightHudMode;
            scope.state.perf.hasBackup = !!data.perf.hasBackup;
          }

          if (data.lastEvent && typeof data.lastEvent === 'object') {
            var evKey = (typeof data.lastEvent.seq === 'number')
              ? ('seq:' + data.lastEvent.seq)
              : (typeof data.lastEvent.ts === 'number' ? ('ts:' + data.lastEvent.ts) : null);
            if (evKey !== null && evKey !== lastEventKey) {
              lastEventKey = evKey;
              scope.state.lastEvent = data.lastEvent;
              showToast(data.lastEvent);
            }
          }
        });
      });

      // Request initial state once mounted
      $timeout(function () {
        runLua('extensions.nohesi_main.requestState()');
      }, 150);

      scope.$on('$destroy', function () {
        if (unbindUpdate) {
          unbindUpdate();
        }
        if (toastTimer) {
          $timeout.cancel(toastTimer);
        }
      });
    }
  };
}]);
