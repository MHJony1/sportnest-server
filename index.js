const dns = require('node:dns');
dns.setServers(['8.8.8.8', '8.8.4.4']);

const express = require('express');
const dotenv = require('dotenv');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const cors = require('cors');
const { createRemoteJWKSet, jwtVerify } = require('jose-cjs');

dotenv.config();

const uri = process.env.MONGODB_URI;
const port = process.env.PORT || 5000;
const app = express();

//middleware
app.use(cors());
app.use(express.json());

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

//verify JWT token

// Use connect method to connect to the server
async function run() {
  try {
    await client.connect();

    const db = client.db('sportnest');
    const facilitiesCollection = db.collection('facilities');

    // GET Route: get all-facilities data
    app.get('/facilities', async (req, res) => {
      const result = await facilitiesCollection.find().toArray();
      res.send(result);
    });

    //GET Route: get a single facility
    app.get('/facilities/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await facilitiesCollection.findOne(query);
      res.send(result);
    });

    //GET Route: get featured facilities(6 data get)
    app.get('/featured', async (req, res) => {
      const result = await facilitiesCollection.find().limit(6).toArray();
      res.send(result);
    });

    // GET Route: get manage-facilities data
    app.get('/manage-facilities', async (req, res) => {
      const email = req.query.email;
      const query = { owner_email: email };
      const myFacilities = await facilitiesCollection.find(query).toArray();
      res.send(myFacilities);
    });

    //POST Route: add a new facility
    app.post('/all-facilities', async (req, res) => {
      const facilityData = req.body;
      console.log(facilityData);
      const result = await facilitiesCollection.insertOne(facilityData);
      res.send(result);
    });

    //ping test
    await client.db('admin').command({ ping: 1 });
    console.log(
      'Pinged your deployment. You successfully connected to MongoDB!',
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get('/', (req, res) => {
  res.send('SportNest Server is running fine!');
});

app.listen(port, () => {
  console.log(`Server is running on port: ${port}`);
});
