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
      var lastEventTs = -1;

      scope.state = {
        active: true,
        score: 0,
        bestScore: 0,
        multiplier: 1.0,
        comboTimer: 0,
        comboDuration: 5.0,
        comboPct: 0,
        speedKmh: 0,
        minScoreSpeedKmh: 80,
        nearMisses: 0,
        closeCalls: 0,
        trafficActive: false,
        trafficCount: 0,
        configuredTrafficCount: 12,
        isMultiplayer: false,
        lastEvent: null,
        leaderboard: [],
        statusMessage: ''
      };

      scope.topLeaderboard = [];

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
        scope.toast.points = ev.points || 0;
        scope.toast.visible = true;

        if (toastTimer) {
          $timeout.cancel(toastTimer);
        }
        toastTimer = $timeout(function () {
          scope.toast.visible = false;
          toastTimer = null;
        }, 2200);
      }

      scope.formatNumber = function (num) {
        var n = Math.floor(Number(num) || 0);
        return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      };

      scope.formatMult = function (m) {
        var val = Number(m);
        if (isNaN(val) || val < 1) {
          val = 1.0;
        }
        return 'x' + val.toFixed(1);
      };

      scope.getMultTier = function () {
        var m = Number(scope.state.multiplier) || 1.0;
        if (m >= 6.0) { return 'tier-max'; }
        if (m >= 3.0) { return 'tier-mid'; }
        if (m > 1.0)  { return 'tier-low'; }
        return 'tier-base';
      };

      function callLua(fnName) {
        if (typeof bngApi !== 'undefined' && bngApi && typeof bngApi.engineLua === 'function') {
          bngApi.engineLua('if extensions.nohesi_main then extensions.nohesi_main.' + fnName + '() end');
        }
      }

      scope.spawnTraffic = function () { callLua('spawnTraffic'); };
      scope.clearTraffic = function () { callLua('clearTraffic'); };
      scope.resetRun = function () { callLua('resetRun'); };
      scope.toggleActive = function () { callLua('toggleActive'); };

      var unbindUpdate = scope.$on('NoHesiUpdate', function (event, data) {
        if (!data || typeof data !== 'object') {
          return;
        }
        scope.$evalAsync(function () {
          scope.state.active = data.active !== false;
          scope.state.score = Number(data.score) || 0;
          scope.state.bestScore = Number(data.bestScore) || 0;
          scope.state.multiplier = Number(data.multiplier) || 1.0;
          scope.state.comboTimer = Number(data.comboTimer) || 0;
          scope.state.comboDuration = Number(data.comboDuration) || 5.0;
          scope.state.comboPct = Math.max(0, Math.min(100, Number(data.comboPct) || 0));
          scope.state.speedKmh = Number(data.speedKmh) || 0;
          scope.state.minScoreSpeedKmh = Number(data.minScoreSpeedKmh) || 80;
          scope.state.nearMisses = Number(data.nearMisses) || 0;
          scope.state.closeCalls = Number(data.closeCalls) || 0;
          scope.state.trafficActive = !!data.trafficActive;
          scope.state.trafficCount = Number(data.trafficCount) || 0;
          scope.state.configuredTrafficCount = Number(data.configuredTrafficCount) || 12;
          scope.state.isMultiplayer = !!data.isMultiplayer;
          scope.state.leaderboard = Array.isArray(data.leaderboard) ? data.leaderboard : [];
          scope.topLeaderboard = scope.state.leaderboard.slice(0, 5);
          scope.state.statusMessage = data.statusMessage || '';

          if (data.lastEvent && typeof data.lastEvent.ts === 'number' && data.lastEvent.ts !== lastEventTs) {
            lastEventTs = data.lastEvent.ts;
            scope.state.lastEvent = data.lastEvent;
            showToast(data.lastEvent);
          }
        });
      });

      // Request initial state once mounted
      $timeout(function () {
        callLua('requestState');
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
