angular.module('beamng.apps')
.directive('noHesiSpeedo', ['StreamsManager', function (StreamsManager) {
  'use strict';

  var RADIUS = 94;
  var CIRCUMFERENCE = 2 * Math.PI * RADIUS; // ~590.619
  var SWEEP_FRACTION = 240 / 360;           // 240 deg classic cockpit arc
  var ARC_LEN = CIRCUMFERENCE * SWEEP_FRACTION; // ~393.746
  var PSI_PER_BAR = 14.5038;

  function safeNum(val, fallback) {
    return (typeof val === 'number' && Number.isFinite(val)) ? val : fallback;
  }

  function clamp(val, minVal, maxVal) {
    if (!Number.isFinite(val)) { return minVal; }
    if (val < minVal) { return minVal; }
    if (val > maxVal) { return maxVal; }
    return val;
  }

  function formatGear(electrics, engineInfo) {
    var raw = null;
    if (electrics && electrics.gear !== undefined && electrics.gear !== null && electrics.gear !== '') {
      raw = electrics.gear;
    } else if (engineInfo && engineInfo[5] !== undefined && engineInfo[5] !== null && engineInfo[5] !== '') {
      raw = engineInfo[5];
    }

    if (raw !== null) {
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        if (raw < 0) { return 'R'; }
        if (raw === 0) { return 'N'; }
        return String(Math.floor(raw));
      }
      var str = String(raw).trim().toUpperCase();
      if (str === '-1') { return 'R'; }
      if (str === '0') { return 'N'; }
      if (str !== '') { return str.slice(0, 3); }
    }

    var idx = safeNum(electrics && electrics.gearIndex, NaN);
    if (!Number.isFinite(idx) && engineInfo) {
      idx = safeNum(engineInfo[16], 0);
    }
    if (!Number.isFinite(idx)) { return 'N'; }
    if (idx < 0) { return 'R'; }
    if (idx === 0) { return 'N'; }
    return String(Math.floor(idx));
  }

  return {
    templateUrl: '/ui/modules/apps/NoHesiSpeedo/app.html',
    replace: true,
    restrict: 'EA',
    scope: true,
    link: function (scope) {
      var streamsList = ['electrics', 'engineInfo'];
      StreamsManager.add(streamsList);

      scope.arcTrackDash = ARC_LEN.toFixed(2) + ' ' + CIRCUMFERENCE.toFixed(2);
      scope.redlineDash = (ARC_LEN * 0.14).toFixed(2) + ' ' + CIRCUMFERENCE.toFixed(2);
      scope.redlineOffset = (-ARC_LEN * 0.86).toFixed(2);

      scope.gauge = {
        speedKmh: 0,
        rpm: 0,
        rpmText: '0',
        maxRpm: 8000,
        redline: 7000,
        gear: 'N',
        throttlePct: 0,
        brakePct: 0,
        hasTurbo: false,
        turboBar: 0,
        turboBarText: '0.00',
        turboPct: 0,
        auraClass: 'normal',
        isRedline: false,
        arcDashOffset: ARC_LEN.toFixed(2)
      };

      var unbind = scope.$on('streamsUpdate', function (event, streams) {
        if (!streams || typeof streams !== 'object') {
          return;
        }

        var e = (streams.electrics && typeof streams.electrics === 'object') ? streams.electrics : null;
        var eng = Array.isArray(streams.engineInfo) ? streams.engineInfo : null;
        if (!e && !eng) {
          return;
        }

        // Max RPM & Redline with strict NaN protection (handles EVs, props, mods)
        var rawMaxRpm = eng ? safeNum(eng[1], NaN) : NaN;
        if (!Number.isFinite(rawMaxRpm) || rawMaxRpm < 1500) {
          rawMaxRpm = e ? safeNum(e.maxrpm, NaN) : NaN;
        }
        var maxRpm = clamp(Number.isFinite(rawMaxRpm) ? rawMaxRpm : 8000, 2000, 18000);

        var rawShiftUp = eng ? safeNum(eng[2], NaN) : NaN;
        var redline = (Number.isFinite(rawShiftUp) && rawShiftUp > 1000 && rawShiftUp < maxRpm)
          ? rawShiftUp
          : Math.round(maxRpm * 0.87);

        // Smoothed RPM (prefer rpmTacho -> rpm -> engineInfo[4])
        var rawRpm = e ? safeNum(e.rpmTacho, NaN) : NaN;
        if (!Number.isFinite(rawRpm) && e) {
          rawRpm = safeNum(e.rpm, NaN);
        }
        if (!Number.isFinite(rawRpm) && eng) {
          rawRpm = safeNum(eng[4], 0);
        }
        var rpm = clamp(Number.isFinite(rawRpm) ? rawRpm : 0, 0, maxRpm * 1.05);
        var rpmRatio = clamp(rpm / maxRpm, 0, 1);

        var redlineFrac = clamp(1 - (redline / maxRpm), 0.08, 0.25);
        var redlineLen = ARC_LEN * redlineFrac;
        var redlineStart = ARC_LEN - redlineLen;

        // Speed (m/s -> km/h, prefer wheelspeed -> airspeed -> engineInfo[10])
        var rawSpeedMs = e ? safeNum(e.wheelspeed, NaN) : NaN;
        if (!Number.isFinite(rawSpeedMs) && e) {
          rawSpeedMs = safeNum(e.airspeed, NaN);
        }
        if (!Number.isFinite(rawSpeedMs) && eng) {
          rawSpeedMs = safeNum(eng[10], 0);
        }
        var speedKmh = Math.round(Math.abs(Number.isFinite(rawSpeedMs) ? rawSpeedMs : 0) * 3.6);
        var auraClass = speedKmh >= 200 ? 'demon' : (speedKmh >= 80 ? 'active' : 'normal');

        // Pedals
        var throttlePct = Math.round(clamp(e ? safeNum(e.throttle, 0) : 0, 0, 1) * 100);
        var brakePct = Math.round(clamp(e ? safeNum(e.brake, 0) : 0, 0, 1) * 100);

        // Turbo Boost (native PSI -> BAR)
        var rawBoostPsi = e ? safeNum(e.turboBoost, NaN) : NaN;
        var hasTurbo = Number.isFinite(rawBoostPsi);
        var turboBar = 0;
        var turboPct = 0;
        if (hasTurbo) {
          turboBar = rawBoostPsi / PSI_PER_BAR;
          var rawMaxPsi = e ? safeNum(e.boostMax, NaN) : NaN;
          var maxBar = (Number.isFinite(rawMaxPsi) && rawMaxPsi > 2) ? (rawMaxPsi / PSI_PER_BAR) : 2.0;
          turboPct = Math.round(clamp(Math.max(0, turboBar) / Math.max(0.5, maxBar), 0, 1) * 100);
        }

        var dashOffset = ARC_LEN * (1 - rpmRatio);
        if (!Number.isFinite(dashOffset)) {
          dashOffset = ARC_LEN;
        }

        var gearStr = formatGear(e, eng);

        scope.$evalAsync(function () {
          scope.gauge.speedKmh = speedKmh;
          scope.gauge.rpm = Math.round(rpm);
          scope.gauge.rpmText = String(Math.round(rpm));
          scope.gauge.maxRpm = Math.round(maxRpm);
          scope.gauge.redline = Math.round(redline);
          scope.gauge.gear = gearStr;
          scope.gauge.throttlePct = throttlePct;
          scope.gauge.brakePct = brakePct;
          scope.gauge.hasTurbo = hasTurbo;
          scope.gauge.turboBar = turboBar;
          scope.gauge.turboBarText = turboBar.toFixed(2);
          scope.gauge.turboPct = turboPct;
          scope.gauge.auraClass = auraClass;
          scope.gauge.isRedline = rpm >= redline;
          scope.gauge.arcDashOffset = dashOffset.toFixed(2);
          scope.redlineDash = redlineLen.toFixed(2) + ' ' + CIRCUMFERENCE.toFixed(2);
          scope.redlineOffset = (-redlineStart).toFixed(2);
        });
      });

      scope.$on('$destroy', function () {
        if (unbind) {
          unbind();
        }
        StreamsManager.remove(streamsList);
      });
    }
  };
}]);
