/// <reference path="../pb_data/types.d.ts" />
migrate((db) => {
  const collection = new Collection({
    "id": "mh8x7dm6763nvw7",
    "created": "2026-12-14 18:27:15.099Z",
    "updated": "2026-12-14 18:27:15.099Z",
    "name": "marketing_email_suppressions",
    "type": "base",
    "system": false,
    "schema": [
      {
        "system": false,
        "id": "zxf8pk7e",
        "name": "user",
        "type": "relation",
        "required": true,
        "presentable": false,
        "unique": false,
        "options": {
          "collectionId": "_pb_users_auth_",
          "cascadeDelete": true,
          "minSelect": null,
          "maxSelect": 1,
          "displayFields": [
            "email",
            "name"
          ]
        }
      },
      {
        "system": false,
        "id": "psaqph5v",
        "name": "email",
        "type": "text",
        "required": true,
        "presentable": false,
        "unique": false,
        "options": {
          "min": 3,
          "max": 320,
          "pattern": ""
        }
      },
      {
        "system": false,
        "id": "ewyo32kg",
        "name": "unsubscribed_at",
        "type": "text",
        "required": true,
        "presentable": false,
        "unique": false,
        "options": {
          "min": 10,
          "max": 40,
          "pattern": ""
        }
      },
      {
        "system": false,
        "id": "qpwh3jat",
        "name": "client",
        "type": "relation",
        "required": false,
        "presentable": false,
        "unique": false,
        "options": {
          "collectionId": "44tmwrwuophbsqk",
          "cascadeDelete": false,
          "minSelect": null,
          "maxSelect": 1,
          "displayFields": [
            "name",
            "email"
          ]
        }
      },
      {
        "system": false,
        "id": "mrzpifyp",
        "name": "source",
        "type": "select",
        "required": false,
        "presentable": false,
        "unique": false,
        "options": {
          "maxSelect": 1,
          "values": [
            "link",
            "admin"
          ]
        }
      }
    ],
    "indexes": [
      "CREATE UNIQUE INDEX `idx_mkt_sup_user_email` ON `marketing_email_suppressions` (\n  `user`,\n  `email`\n)",
      "CREATE INDEX `idx_mkt_sup_user` ON `marketing_email_suppressions` (`user`)"
    ],
    "listRule": "",
    "viewRule": "",
    "createRule": "",
    "updateRule": "",
    "deleteRule": "",
    "options": {}
  });

  return Dao(db).saveCollection(collection);
}, (db) => {
  const dao = new Dao(db);
  const collection = dao.findCollectionByNameOrId("mh8x7dm6763nvw7");

  return dao.deleteCollection(collection);
})
