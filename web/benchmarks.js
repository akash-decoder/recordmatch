const BENCHMARKS = {
  "FEBRL 2": {
    "records": 5000,
    "true_pairs": 1934,
    "candidates": 69319,
    "blocked": 23,
    "rules": {
      "flagged": 1683,
      "correct": 1674,
      "false_alerts": 9,
      "missed": 260,
      "precision": 0.994652,
      "recall": 0.865564,
      "f1": 0.925629
    },
    "models": {
      "Logistic regression": {
        "0.25": {
          "flagged": 2139,
          "correct": 1871,
          "false_alerts": 268,
          "missed": 63,
          "precision": 0.874708,
          "recall": 0.967425,
          "f1": 0.918733
        },
        "0.5": {
          "flagged": 1946,
          "correct": 1851,
          "false_alerts": 95,
          "missed": 83,
          "precision": 0.951182,
          "recall": 0.957084,
          "f1": 0.954124
        },
        "0.75": {
          "flagged": 1789,
          "correct": 1780,
          "false_alerts": 9,
          "missed": 154,
          "precision": 0.994969,
          "recall": 0.920372,
          "f1": 0.956218
        },
        "0.9": {
          "flagged": 1697,
          "correct": 1694,
          "false_alerts": 3,
          "missed": 240,
          "precision": 0.998232,
          "recall": 0.875905,
          "f1": 0.933076
        },
        "0.95": {
          "flagged": 1612,
          "correct": 1611,
          "false_alerts": 1,
          "missed": 323,
          "precision": 0.99938,
          "recall": 0.832989,
          "f1": 0.908629
        },
        "0.99": {
          "flagged": 1347,
          "correct": 1347,
          "false_alerts": 0,
          "missed": 587,
          "precision": 1.0,
          "recall": 0.696484,
          "f1": 0.821091
        }
      },
      "Random forest": {
        "0.25": {
          "flagged": 2801,
          "correct": 1903,
          "false_alerts": 898,
          "missed": 31,
          "precision": 0.6794,
          "recall": 0.983971,
          "f1": 0.803801
        },
        "0.5": {
          "flagged": 2274,
          "correct": 1881,
          "false_alerts": 393,
          "missed": 53,
          "precision": 0.827177,
          "recall": 0.972596,
          "f1": 0.894011
        },
        "0.75": {
          "flagged": 2103,
          "correct": 1813,
          "false_alerts": 290,
          "missed": 121,
          "precision": 0.862102,
          "recall": 0.937435,
          "f1": 0.898192
        },
        "0.9": {
          "flagged": 1686,
          "correct": 1665,
          "false_alerts": 21,
          "missed": 269,
          "precision": 0.987544,
          "recall": 0.86091,
          "f1": 0.91989
        },
        "0.95": {
          "flagged": 1533,
          "correct": 1533,
          "false_alerts": 0,
          "missed": 401,
          "precision": 1.0,
          "recall": 0.792658,
          "f1": 0.884338
        },
        "0.99": {
          "flagged": 1107,
          "correct": 1107,
          "false_alerts": 0,
          "missed": 827,
          "precision": 1.0,
          "recall": 0.572389,
          "f1": 0.72805
        }
      }
    }
  },
  "FEBRL 3": {
    "records": 5000,
    "true_pairs": 6538,
    "candidates": 56196,
    "blocked": 98,
    "rules": {
      "flagged": 5524,
      "correct": 5523,
      "false_alerts": 1,
      "missed": 1015,
      "precision": 0.999819,
      "recall": 0.844754,
      "f1": 0.915769
    },
    "models": {
      "Logistic regression": {
        "0.25": {
          "flagged": 6419,
          "correct": 6274,
          "false_alerts": 145,
          "missed": 264,
          "precision": 0.977411,
          "recall": 0.959621,
          "f1": 0.968434
        },
        "0.5": {
          "flagged": 6168,
          "correct": 6121,
          "false_alerts": 47,
          "missed": 417,
          "precision": 0.99238,
          "recall": 0.936219,
          "f1": 0.963482
        },
        "0.75": {
          "flagged": 5846,
          "correct": 5844,
          "false_alerts": 2,
          "missed": 694,
          "precision": 0.999658,
          "recall": 0.893851,
          "f1": 0.943798
        },
        "0.9": {
          "flagged": 5464,
          "correct": 5464,
          "false_alerts": 0,
          "missed": 1074,
          "precision": 1.0,
          "recall": 0.83573,
          "f1": 0.910515
        },
        "0.95": {
          "flagged": 5151,
          "correct": 5151,
          "false_alerts": 0,
          "missed": 1387,
          "precision": 1.0,
          "recall": 0.787856,
          "f1": 0.881341
        },
        "0.99": {
          "flagged": 4228,
          "correct": 4228,
          "false_alerts": 0,
          "missed": 2310,
          "precision": 1.0,
          "recall": 0.646681,
          "f1": 0.785436
        }
      },
      "Random forest": {
        "0.25": {
          "flagged": 7025,
          "correct": 6389,
          "false_alerts": 636,
          "missed": 149,
          "precision": 0.909466,
          "recall": 0.97721,
          "f1": 0.942122
        },
        "0.5": {
          "flagged": 6534,
          "correct": 6307,
          "false_alerts": 227,
          "missed": 231,
          "precision": 0.965259,
          "recall": 0.964668,
          "f1": 0.964963
        },
        "0.75": {
          "flagged": 6171,
          "correct": 6022,
          "false_alerts": 149,
          "missed": 516,
          "precision": 0.975855,
          "recall": 0.921077,
          "f1": 0.947675
        },
        "0.9": {
          "flagged": 5434,
          "correct": 5421,
          "false_alerts": 13,
          "missed": 1117,
          "precision": 0.997608,
          "recall": 0.829153,
          "f1": 0.905613
        },
        "0.95": {
          "flagged": 4895,
          "correct": 4894,
          "false_alerts": 1,
          "missed": 1644,
          "precision": 0.999796,
          "recall": 0.748547,
          "f1": 0.856118
        },
        "0.99": {
          "flagged": 3529,
          "correct": 3529,
          "false_alerts": 0,
          "missed": 3009,
          "precision": 1.0,
          "recall": 0.539768,
          "f1": 0.701103
        }
      }
    }
  },
  "Restaurants": {
    "records": 864,
    "true_pairs": 112,
    "candidates": 1139,
    "blocked": 7,
    "rules": {
      "flagged": 104,
      "correct": 75,
      "false_alerts": 29,
      "missed": 37,
      "precision": 0.721154,
      "recall": 0.669643,
      "f1": 0.694444
    },
    "models": {
      "Logistic regression": {
        "0.25": {
          "flagged": 948,
          "correct": 103,
          "false_alerts": 845,
          "missed": 9,
          "precision": 0.10865,
          "recall": 0.919643,
          "f1": 0.19434
        },
        "0.5": {
          "flagged": 879,
          "correct": 101,
          "false_alerts": 778,
          "missed": 11,
          "precision": 0.114903,
          "recall": 0.901786,
          "f1": 0.203835
        },
        "0.75": {
          "flagged": 155,
          "correct": 90,
          "false_alerts": 65,
          "missed": 22,
          "precision": 0.580645,
          "recall": 0.803571,
          "f1": 0.674157
        },
        "0.9": {
          "flagged": 110,
          "correct": 80,
          "false_alerts": 30,
          "missed": 32,
          "precision": 0.727273,
          "recall": 0.714286,
          "f1": 0.720721
        },
        "0.95": {
          "flagged": 102,
          "correct": 73,
          "false_alerts": 29,
          "missed": 39,
          "precision": 0.715686,
          "recall": 0.651786,
          "f1": 0.682243
        },
        "0.99": {
          "flagged": 34,
          "correct": 32,
          "false_alerts": 2,
          "missed": 80,
          "precision": 0.941176,
          "recall": 0.285714,
          "f1": 0.438356
        }
      },
      "Random forest": {
        "0.25": {
          "flagged": 1000,
          "correct": 105,
          "false_alerts": 895,
          "missed": 7,
          "precision": 0.105,
          "recall": 0.9375,
          "f1": 0.188849
        },
        "0.5": {
          "flagged": 997,
          "correct": 104,
          "false_alerts": 893,
          "missed": 8,
          "precision": 0.104313,
          "recall": 0.928571,
          "f1": 0.187556
        },
        "0.75": {
          "flagged": 933,
          "correct": 88,
          "false_alerts": 845,
          "missed": 24,
          "precision": 0.094319,
          "recall": 0.785714,
          "f1": 0.168421
        },
        "0.9": {
          "flagged": 781,
          "correct": 50,
          "false_alerts": 731,
          "missed": 62,
          "precision": 0.06402,
          "recall": 0.446429,
          "f1": 0.111982
        },
        "0.95": {
          "flagged": 36,
          "correct": 2,
          "false_alerts": 34,
          "missed": 110,
          "precision": 0.055556,
          "recall": 0.017857,
          "f1": 0.027027
        },
        "0.99": {
          "flagged": 0,
          "correct": 0,
          "false_alerts": 0,
          "missed": 112,
          "precision": null,
          "recall": 0.0,
          "f1": 0.0
        }
      }
    }
  }
};
